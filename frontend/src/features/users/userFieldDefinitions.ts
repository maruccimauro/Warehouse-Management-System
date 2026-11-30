import type { FieldDefinition } from '@/shared/fields/fieldDefinition';
import { UserField } from './UserFields';
import { normalizeUsername } from './usersApi';

// Usuario en el diccionario de campos (regla de diseño de pantallas, punto 2): se identifica por
// su código y lleva el F4 de servidor de usuarios.
export const userField: FieldDefinition = { id: 'user', control: UserField, normalize: normalizeUsername };
