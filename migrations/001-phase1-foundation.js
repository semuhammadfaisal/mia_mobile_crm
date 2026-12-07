/**
 * Phase 1 is initialized idempotently by `npm run db:init`.
 * MongoDB schema validation is owned by Mongoose models; this marker documents
 * the first deployment boundary for future forward-only data migrations.
 */
module.exports = { id: '001-phase1-foundation', async up() {}, async down() { throw new Error('Foundation migration is not reversible'); } };
