## Summary
Describe what changed and which Assessment (01–15) this PR addresses.

## Security & Multi-Tenant Checklist
- [ ] All queries scope strictly by `organization_id` from verified JWT actor claims
- [ ] No secrets, tokens, or `.env` files committed
- [ ] Input validation enforced server-side via Zod/Pydantic

## AI & Prompt Safety Checklist (If applicable)
- [ ] `prompts/registry.json` version updated with change rationale
- [ ] Tested deterministic AI evaluation suite (`npm run test:ai-eval` inside `backend/`)
- [ ] Verified graceful fallback when AI provider is disabled or unavailable

## Verification
- [ ] `npm test` & `npm run build` (Frontend)
- [ ] `cd backend && npm test && npm run typecheck`
- [ ] `pytest python/tests`
