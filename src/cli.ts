#!/usr/bin/env node
/**
 * canvas-test CLI — drop-in alternative to `pac test run` for canvas apps.
 *
 * Usage:
 *   canvas-test --plan suites/Suite-X.fx.yaml \
 *               --app-url https://apps.powerapps.com/play/e/<env>/an/<app>?tenantId=<tenant>
 *
 *   # Or with discrete IDs (constructs the URL):
 *   canvas-test --plan suites/Suite-X.fx.yaml \
 *               --env-id <guid> --app <logical-name> --tenant <guid>
 *
 *   --headed       Show the browser window (default headless)
 *   --output-dir   Where to write Playwright artifacts (default ./test-results)
 */
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

interface Args {
  plan?: string;
  appUrl?: string;
  envId?: string;
  app?: string;
  tenant?: string;
  headed?: boolean;
  outputDir?: string;
  help?: boolean;
}

function parseArgs(argv: string[]): Args {
  const out: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case '--plan': case '-p': out.plan = next(); break;
      case '--app-url': out.appUrl = next(); break;
      case '--env-id': case '--environment-id': case '--env': out.envId = next(); break;
      case '--app': case '--app-name': out.app = next(); break;
      case '--tenant': case '-t': out.tenant = next(); break;
      case '--headed': out.headed = true; break;
      case '--output-dir': case '-o': out.outputDir = next(); break;
      case '--help': case '-h': out.help = true; break;
      default:
        if (a.startsWith('--')) {
          console.error(`Unknown flag: ${a}`);
          process.exit(2);
        }
    }
  }
  return out;
}

function buildAppUrl(args: Args): string {
  if (args.appUrl) return args.appUrl;
  if (args.envId && args.app && args.tenant) {
    return `https://apps.powerapps.com/play/e/${args.envId}/an/${args.app}?tenantId=${args.tenant}&source=canvas-test`;
  }
  console.error('Need either --app-url OR --env-id + --app + --tenant.');
  process.exit(2);
}

function help(): void {
  console.log(`canvas-test — run Power Apps Canvas tests via Playwright

Usage:
  canvas-test --plan <Suite-X.fx.yaml> [--app-url <url> | --env-id <guid> --app <name> --tenant <guid>] [options]

Options:
  --plan, -p <path>           Path to Suite-X.fx.yaml file (required)
  --app-url <url>             Full play URL of the canvas app
  --env-id <guid>             Power Platform environment ID
  --app <name>                Canvas app logical name (e.g. evo_myapp_abc12)
  --tenant <guid>             Tenant ID
  --headed                    Show the browser (default: headless)
  --output-dir <path>         Where to write artifacts (default: ./test-results)
  --help, -h                  Print this help

Examples:
  canvas-test --plan suites/Suite-RundgangAdmin.fx.yaml \\
              --env-id 6576eeeb-... --app evo_rundgang_e62e3 --tenant 085c0b65-...

  canvas-test --plan suites/Suite-X.fx.yaml --app-url 'https://apps.powerapps.com/play/...'
`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { help(); process.exit(0); }

  if (!args.plan) {
    console.error('--plan <Suite-X.fx.yaml> is required.');
    process.exit(2);
  }
  const planAbs = path.resolve(args.plan);
  if (!fs.existsSync(planAbs)) {
    console.error(`Plan file not found: ${planAbs}`);
    process.exit(2);
  }

  const appUrl = buildAppUrl(args);
  const repoRoot = path.resolve(__dirname, '..');
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    APP_URL: appUrl,
    SUITE_PATH: planAbs,
  };
  if (args.headed) env.HEADED = '1';

  // Spawn `npx playwright test` from the repo root so the config and node_modules resolve.
  const playwrightArgs = ['playwright', 'test', 'tests/suite-runner.spec.ts'];
  if (args.outputDir) playwrightArgs.push(`--output=${path.resolve(args.outputDir)}`);

  console.log(`canvas-test: plan=${planAbs}`);
  console.log(`canvas-test: app-url=${appUrl}`);
  console.log(`canvas-test: ${args.headed ? 'headed' : 'headless'}`);

  const child = spawn('npx', playwrightArgs, {
    cwd: repoRoot,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  child.on('exit', (code) => process.exit(code ?? 1));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
