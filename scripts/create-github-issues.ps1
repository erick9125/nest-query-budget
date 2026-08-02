# Creates initial labels and issues for nest-query-budget.
# Requires: gh auth login

$ErrorActionPreference = 'Stop'
$repo = 'erick9125/nest-query-budget'

$labels = @(
  @{ name = 'feature'; color = '1D76DB'; description = 'New functionality' },
  @{ name = 'testing'; color = '0E8A16'; description = 'Tests and verification' },
  @{ name = 'documentation'; color = '0075CA'; description = 'Docs and examples' },
  @{ name = 'prisma'; color = '5319E7'; description = 'Prisma adapter work' },
  @{ name = 'performance'; color = 'D93F0B'; description = 'Performance and budgets' },
  @{ name = 'good first issue'; color = '7057FF'; description = 'Good for newcomers' },
  @{ name = 'help wanted'; color = '008672'; description = 'Extra attention needed' }
)

foreach ($label in $labels) {
  gh label create $label.name --repo $repo --color $label.color --description $label.description --force | Out-Null
}

$issues = @(
  @{
    title = 'feat: implement AsyncLocalStorage query measurement context'
    labels = 'feature,performance'
    body = @'
## Goal
Implement isolated query measurement scopes with AsyncLocalStorage.

## Acceptance
- [ ] Open a scope and record queries inside it
- [ ] Ignore queries outside a scope
- [ ] Isolate concurrent scopes
- [ ] Reject nested scopes
- [ ] Clean up after errors
'@
  },
  @{
    title = 'feat: capture Prisma query events'
    labels = 'feature,prisma'
    body = @'
## Goal
Capture Prisma SQL, parameters, duration, and target through the adapter.

## Notes
Prisma `$on('query')` loses AsyncLocalStorage. Use sole-active attribution plus the client extension for concurrent scopes.
'@
  },
  @{
    title = 'feat: add query count budget'
    labels = 'feature,performance'
    body = 'Evaluate `maxQueries` and fail tests with a clear expected/actual report.'
  },
  @{
    title = 'feat: detect exact duplicate queries'
    labels = 'feature,performance'
    body = 'Detect same normalized SQL + same parameters using exact fingerprints.'
  },
  @{
    title = 'feat: detect repeated query patterns'
    labels = 'feature,performance'
    body = 'Detect same normalized SQL with different parameters. Report as possible N+1, never confirmed N+1.'
  },
  @{
    title = 'feat: calculate slow and total query duration'
    labels = 'feature,performance'
    body = 'Compute slow query count, total duration, and maximum single-query duration.'
  },
  @{
    title = 'feat: add query budget evaluator'
    labels = 'feature'
    body = 'Compare metrics against optional budget fields and accumulate multiple violations.'
  },
  @{
    title = 'feat: format actionable budget violation reports'
    labels = 'feature,documentation'
    body = 'Produce console reports with failed budgets, limits, actuals, and repeated query evidence without leaking raw parameters by default.'
  },
  @{
    title = 'test: verify concurrent scope isolation'
    labels = 'testing,performance'
    body = 'Prove concurrent AsyncLocalStorage scopes do not mix recorded queries.'
  },
  @{
    title = 'test: add PostgreSQL integration tests with Testcontainers'
    labels = 'testing,prisma'
    body = 'Use real PostgreSQL via Testcontainers to validate Prisma capture, parameters, durations, and Nest-friendly flows.'
  },
  @{
    title = 'docs: document exact duplicates vs repeated patterns'
    labels = 'documentation,good first issue'
    body = 'Explain the difference with examples and the possible N+1 wording policy.'
  },
  @{
    title = 'docs: document parameter redaction and security considerations'
    labels = 'documentation,good first issue'
    body = 'Document that parameters are used for fingerprints but redacted from default reports.'
  }
)

foreach ($issue in $issues) {
  gh issue create --repo $repo --title $issue.title --label $issue.labels --body $issue.body
}
