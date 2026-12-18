## Summary
Briefly describe what this pull request changes and why.

## Related Issues
Closes #

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Documentation / repository maintenance
- [ ] Refactoring / performance improvement

## Checklist
- [ ] Changes follow Laravel / TypeScript conventions and preserve multi-tenant business isolation.
- [ ] Financial calculations use deterministic decimal arithmetic (`brick/math`) and handle missing data explicitly.
- [ ] No API keys, `.env` files, real customer data, or private uploads are included.
- [ ] Automated tests use Mock AI mode / HTTP fakes (no live paid provider requests).
- [ ] Relevant documentation (`docs/`, `CHANGELOG.md`) is updated where applicable.

## Verification Run
List the exact checks executed locally:
- [ ] `php artisan test`
- [ ] `composer lint:check`
- [ ] `npm test`
- [ ] `npm run check`
- [ ] `npm run types:check`
- [ ] `npm run build`
