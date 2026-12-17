# Contributing

## Development

```bash
npm ci
npm test            # Jest
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint
npm run build       # tsc to dist/, also run by npm pack and npm publish
```

TypeScript source, compiled to `dist/` for release. Tests need Node 24.9+
(Jest loads the ESM-only `@cucumber` packages only there). `npm test` runs
the generator against throwaway projects on disk, with no device, and the
report against `fixtures/`: `commands.json` and screenshots as Maestro 2.8.0
recorded them on a device, a green run and a red one, with the app's content
swapped for the test project's.

The public API is the `gherkin-maestro` command (`generate`, `report`,
`summary`) and the two JSON Schemas. Nothing else in the package is meant to
be imported; a change to the public API is a semver change.

How the package works and why it is built this way: [docs/design.md](docs/design.md).

## Release

Bump `version` in `package.json` in a pull request. Once it is merged, tag
the merge commit on `main` (`git tag vX.Y.Z && git push origin vX.Y.Z`). A
`v*` tag on `main` runs the release workflow, which stages the package on
npm; a maintainer approves it there.
