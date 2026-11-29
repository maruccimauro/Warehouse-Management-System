<?php

namespace App\Shared\Http\Listing;

use Carbon\CarbonImmutable;
use DateTimeZone;
use Illuminate\Auth\Access\Response;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use LogicException;

/**
 * Petición de listado con paginación por página, filtros y orden con lista
 * blanca de campos (E2.10).
 *
 * Cada listado declara qué campos admite filtrar y ordenar, como los criterios
 * de una pantalla de selección de SAP. Lo que no está declarado se rechaza con
 * 422 VALIDATION_FAILED (ADR-010) en lugar de ignorarse en silencio, y la
 * columna nunca sale de la petición: solo de la lista declarada. Las reglas son
 * de Form Request para que la documentación OpenAPI las tome sin anotaciones
 * (ADR-012).
 *
 * Parámetros: filter[campo]=valor, sort=campo o sort=-campo (descendente),
 * page y per_page. La respuesta usa el paginador de Laravel con total, porque
 * la grilla de datos maestros muestra el total y salta de página; el libro de
 * movimientos de E3 usará cursor.
 */
abstract class ListRequest extends FormRequest
{
    public const DEFAULT_PER_PAGE = 50;

    public const MAX_PER_PAGE = 200;

    public const MAX_FILTER_LENGTH = 100;

    public const MAX_FILTER_VALUES = 50;

    /**
     * Campos filtrables: nombre de la columna del modelo => modo.
     *
     * @return array<string, FilterMode>
     */
    abstract protected function filters(): array;

    /**
     * Columnas del modelo por las que se puede ordenar.
     *
     * @return list<string>
     */
    abstract protected function sorts(): array;

    /**
     * Orden cuando la petición no indica uno, con la misma sintaxis que sort.
     */
    abstract protected function defaultSort(): string;

    /**
     * Reglas del valor de los filtros que no son texto, por campo. Por ejemplo,
     * 'zone_id' => ['integer'] o 'is_active' => ['boolean'], para que un valor
     * inválido sea 422 y no un error de conversión de la base. Sin regla
     * propia, el valor es texto de hasta MAX_FILTER_LENGTH caracteres.
     *
     * @return array<string, list<mixed>>
     */
    protected function filterValueRules(): array
    {
        return [];
    }

    /**
     * Campos de fecha y hora (TIMESTAMPTZ) que se filtran por día calendario,
     * como la fecha de contabilización de una pantalla de selección: el valor
     * es Y-m-d y cada día va de las 00:00 a las 00:00 del día siguiente en la
     * zona del parámetro timezone (IANA), o en la de la aplicación sin él. EQ
     * es el día entero, LE incluye el día y BT incluye los dos extremos. La
     * condición compara la columna con los límites calculados, para que use
     * su índice. Solo con FilterMode::Selection.
     *
     * @return list<string>
     */
    protected function dateFilters(): array
    {
        return [];
    }

    /**
     * Un listado dentro de un recurso con alcance (las ubicaciones de un
     * depósito, por ejemplo) redefine este método con la Policy del recurso:
     * Laravel autoriza antes de validar, y así un usuario sin alcance recibe
     * 404 y no un 422 que revele que el recurso existe (REG-005). Un listado
     * general filtra con el scope visibleTo en el controlador.
     */
    public function authorize(): bool|Response
    {
        return true;
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        // Sin filtros declarados, prohibited equivale a array con la lista vacía
        // (un filter con claves es 422) y Scramble lo puede documentar.
        $filterRule = $this->filters() === []
            ? ['prohibited']
            : ['sometimes', 'array:'.implode(',', array_keys($this->filters()))];

        $rules = [
            'filter' => $filterRule,
            'sort' => ['sometimes', 'string', Rule::in($this->sortValues())],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:'.self::MAX_PER_PAGE],
        ];

        $valueRules = $this->filterValueRules();
        $dateFilters = $this->dateFilters();

        if ($dateFilters !== []) {
            $rules['timezone'] = ['sometimes', 'string', 'timezone:all'];
        }

        foreach ($this->filters() as $field => $mode) {
            $isDate = in_array($field, $dateFilters, true);

            if ($isDate && $mode !== FilterMode::Selection) {
                throw new LogicException(static::class." declara la fecha {$field} sin FilterMode::Selection.");
            }

            $value = $valueRules[$field] ?? ($isDate ? ['date_format:Y-m-d'] : ['string', 'max:'.self::MAX_FILTER_LENGTH]);

            if ($mode === FilterMode::In) {
                $rules["filter.{$field}"] = ['sometimes', 'nullable', 'list', 'max:'.self::MAX_FILTER_VALUES];
                $rules["filter.{$field}.*"] = ['required', ...$value];
            } elseif ($mode === FilterMode::Selection) {
                $entry = "filter.{$field}.*";
                $withHigh = implode(',', [SelectionOption::Between->value, SelectionOption::NotBetween->value]);

                $rules["filter.{$field}"] = ['sometimes', 'nullable', 'list', 'max:'.self::MAX_FILTER_VALUES];
                $rules[$entry] = ['required', 'array:sign,option,low,high'];
                $rules["{$entry}.sign"] = ['sometimes', Rule::enum(SelectionSign::class)];
                $options = Rule::enum(SelectionOption::class);
                // Un patrón con * no tiene sentido sobre un número ni sobre una
                // fecha: el valor no lo admite.
                $rules["{$entry}.option"] = ['required', $isDate || in_array('integer', $value, true)
                    ? $options->except([SelectionOption::ContainsPattern, SelectionOption::NotContainsPattern])
                    : $options];
                $rules["{$entry}.low"] = ['required', ...$value];
                $rules["{$entry}.high"] = ["required_if:{$entry}.option,{$withHigh}", "prohibited_unless:{$entry}.option,{$withHigh}", ...$value];
            } else {
                $rules["filter.{$field}"] = ['sometimes', 'nullable', ...$value];
            }
        }

        return $rules;
    }

    /**
     * Aplica los filtros y el orden validados. El orden agrega la clave
     * primaria como desempate, para que dos páginas no repitan ni salteen filas
     * con el mismo valor en la columna ordenada.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @return Builder<TModel>
     */
    public function apply(Builder $query): Builder
    {
        $this->applyFilters($query);

        $sort = $this->validated('sort', $this->defaultSort());
        $sort = is_string($sort) ? $sort : $this->defaultSort();
        $column = ltrim($sort, '-');

        $query->orderBy($query->qualifyColumn($column), str_starts_with($sort, '-') ? 'desc' : 'asc');

        $key = $query->getModel()->getKeyName();
        if ($column !== $key) {
            $query->orderBy($query->qualifyColumn($key));
        }

        return $query;
    }

    /**
     * Filtra, ordena y pagina. Los enlaces de página conservan los parámetros
     * de la petición.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @return LengthAwarePaginator<int, TModel>
     */
    public function paginate(Builder $query): LengthAwarePaginator
    {
        $perPage = $this->validated('per_page', self::DEFAULT_PER_PAGE);

        return $this->apply($query)
            ->paginate(is_numeric($perPage) ? (int) $perPage : self::DEFAULT_PER_PAGE)
            ->withQueryString();
    }

    /**
     * @return list<string>
     */
    private function sortValues(): array
    {
        $values = [];

        foreach ($this->sorts() as $column) {
            $values[] = $column;
            $values[] = '-'.$column;
        }

        return $values;
    }

    /**
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     */
    private function applyFilters(Builder $query): void
    {
        $values = $this->validated('filter', []);
        $values = is_array($values) ? $values : [];
        $dateFilters = $this->dateFilters();

        foreach ($this->filters() as $field => $mode) {
            $value = $values[$field] ?? null;

            // Un criterio vacío no restringe, como en una pantalla de selección.
            if ($value === null || $value === [] || $value === '') {
                continue;
            }

            $column = $query->qualifyColumn($field);

            match ($mode) {
                FilterMode::Exact => $query->where($column, $value),
                FilterMode::Partial => $query->whereLike($column, '%'.self::escapeLike(self::asString($value)).'%'),
                FilterMode::In => $query->whereIn($column, (array) $value),
                FilterMode::Selection => self::applySelection($query, $column, (array) $value, in_array($field, $dateFilters, true) ? $this->dayZone() : null),
                FilterMode::Custom => $this->applyCustomFilter($query, $field, $value),
            };
        }
    }

    /**
     * Semántica de SELECT-OPTIONS de SAP: (I1 O I2 O ...) Y NO (E1 O E2 O ...).
     * Una fila con la columna nula no la descarta una exclusión: en SQL,
     * NOT (NULL = x) es desconocido y la fila se perdería sin cumplir la entrada.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @param  array<mixed>  $entries  ya validadas por rules()
     * @param  DateTimeZone|null  $dayZone  zona de los días en un campo de dateFilters()
     */
    private static function applySelection(Builder $query, string $column, array $entries, ?DateTimeZone $dayZone = null): void
    {
        $includes = [];
        $excludes = [];

        foreach ($entries as $entry) {
            if (! is_array($entry)) {
                continue;
            }

            $sign = SelectionSign::tryFrom(self::asString($entry['sign'] ?? SelectionSign::Include->value));

            if ($sign === SelectionSign::Exclude) {
                $excludes[] = $entry;
            } else {
                $includes[] = $entry;
            }
        }

        if ($includes !== []) {
            $query->where(function (Builder $any) use ($column, $includes, $dayZone): void {
                foreach ($includes as $entry) {
                    $any->orWhere(fn (Builder $one) => self::whereEntry($one, $column, $entry, $dayZone));
                }
            });
        }

        if ($excludes !== []) {
            $query->where(function (Builder $kept) use ($column, $excludes, $dayZone): void {
                $kept->whereNull($column)->orWhereNot(function (Builder $any) use ($column, $excludes, $dayZone): void {
                    foreach ($excludes as $entry) {
                        $any->orWhere(fn (Builder $one) => self::whereEntry($one, $column, $entry, $dayZone));
                    }
                });
            });
        }
    }

    /**
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @param  array<mixed>  $entry
     */
    private static function whereEntry(Builder $query, string $column, array $entry, ?DateTimeZone $dayZone = null): void
    {
        $option = SelectionOption::from(self::asString($entry['option'] ?? ''));
        $low = $entry['low'] ?? null;
        $high = $entry['high'] ?? null;

        if ($dayZone !== null) {
            self::whereDays($query, $column, $option, self::asString($low), self::asString($high ?? $low), $dayZone);

            return;
        }

        match ($option) {
            SelectionOption::Equal => $query->where($column, '=', $low),
            SelectionOption::NotEqual => $query->where($column, '<>', $low),
            SelectionOption::GreaterThan => $query->where($column, '>', $low),
            SelectionOption::GreaterOrEqual => $query->where($column, '>=', $low),
            SelectionOption::LessThan => $query->where($column, '<', $low),
            SelectionOption::LessOrEqual => $query->where($column, '<=', $low),
            SelectionOption::Between => $query->whereBetween($column, [$low, $high]),
            SelectionOption::NotBetween => $query->whereNotBetween($column, [$low, $high]),
            SelectionOption::ContainsPattern => $query->whereLike($column, self::likePattern(self::asString($low))),
            SelectionOption::NotContainsPattern => $query->whereNotLike($column, self::likePattern(self::asString($low))),
        };
    }

    /**
     * Entrada de selección sobre días calendario: cada día es el intervalo
     * [inicio, inicio del día siguiente) en la zona indicada, y la condición
     * compara la columna con esos límites en UTC.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     */
    private static function whereDays(Builder $query, string $column, SelectionOption $option, string $low, string $high, DateTimeZone $zone): void
    {
        $from = self::dayStart($low, $zone);
        $until = self::dayStart($high, $zone)->addDay();

        match ($option) {
            SelectionOption::Equal, SelectionOption::Between => $query->where($column, '>=', self::utc($from))->where($column, '<', self::utc($until)),
            SelectionOption::NotEqual, SelectionOption::NotBetween => $query->where(fn (Builder $outside) => $outside->where($column, '<', self::utc($from))->orWhere($column, '>=', self::utc($until))),
            SelectionOption::GreaterThan => $query->where($column, '>=', self::utc($until)),
            SelectionOption::GreaterOrEqual => $query->where($column, '>=', self::utc($from)),
            SelectionOption::LessThan => $query->where($column, '<', self::utc($from)),
            SelectionOption::LessOrEqual => $query->where($column, '<', self::utc($until)),
            SelectionOption::ContainsPattern, SelectionOption::NotContainsPattern => throw new LogicException('Una fecha no admite patrón.'),
        };
    }

    private static function dayStart(string $day, DateTimeZone $zone): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('!Y-m-d', $day, $zone)
            ?: throw new LogicException("Fecha {$day} no validada.");
    }

    /**
     * Límite en UTC con su desplazamiento: un DateTimeInterface como binding
     * se formatea sin zona y PostgreSQL lo leería en la de la sesión.
     */
    private static function utc(CarbonImmutable $moment): string
    {
        return $moment->utc()->format('Y-m-d H:i:sP');
    }

    /**
     * Zona de los días de los campos de dateFilters(): la del parámetro
     * timezone, ya validado, o la de la aplicación.
     */
    private function dayZone(): DateTimeZone
    {
        $zone = $this->validated('timezone');

        return new DateTimeZone(is_string($zone) ? $zone : (string) config('app.timezone'));
    }

    /**
     * Patrón de CP y NP: * es cualquier cantidad de caracteres y el resto se
     * busca literal. A-01* son las ubicaciones del pasillo A, estantería 01.
     */
    private static function likePattern(string $value): string
    {
        return str_replace('*', '%', self::escapeLike($value));
    }

    /**
     * Aplica un filtro declarado con FilterMode::Custom, con el valor ya
     * validado y no vacío. El listado que declara uno redefine este método.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     */
    protected function applyCustomFilter(Builder $query, string $field, mixed $value): void
    {
        throw new LogicException(static::class." declara el filtro {$field} como Custom sin aplicarlo.");
    }

    private static function asString(mixed $value): string
    {
        return is_scalar($value) ? (string) $value : '';
    }

    /**
     * Escapa los comodines de LIKE para que el valor se busque literal. La
     * barra invertida es el carácter de escape por defecto de PostgreSQL.
     */
    private static function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}
