// All shared Zod schemas live here. Why share schemas between api and web?
//   - Web validates form input client-side -> instant feedback to user.
//   - Api validates the same input server-side -> never trust the client.
//   - Defining the schema once means both ends agree on the contract;
//     a typo in a field name fails at compile time, not at 3am in prod.
//
// Convention: each domain entity gets its own file (auth.ts, product.ts, ...).
// We re-export them all here so consumers do `import { LoginSchema } from '@shopping-app/shared'`.
export * from './admin.js';
export * from './auth.js';
export * from './cart.js';
export * from './category.js';
export * from './order.js';
export * from './product.js';
