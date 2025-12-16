# makenv (TypeScript)

CLI wizard for managing `.env` files from templates with validation and interactive prompts.

This is the Node.js/TypeScript version of makenv.

## Features

- **Interactive wizard** for filling environment variables with descriptions and validation
- **Non-interactive mode** for CI/CD pipelines
- **Template annotations** for type validation, defaults, and required fields
- **Preserves template structure** - comments/ordering are kept; extra variables are appended
- **Multiple targets** - generate multiple `.env` files from one template
- **Smart merging** - existing values are preserved by default
- **Backup support** - automatically creates `.bak` files before overwriting

## Requirements

- Node.js 18+

## Installation

```bash
npm install
npm run build
npm link  # to use globally
```

Or install directly:

```bash
npm install -g .
```

## Quick Start

### 1. Create a template file (`sample.env` or `.env.example`)

```bash
# Database Configuration
# @required
# @type url
DATABASE_URL=

# Server port
# @type number
# @default 3000
PORT=3000

# Application environment
# @enum development,staging,production
# @default development
ENVIRONMENT=development

# Enable debug mode
# @type boolean
# @default false
DEBUG=false

# API secret key
# @required
# @secret
API_KEY=
```

### 2. Run the wizard

```bash
makenv generate
```

The wizard will prompt you for each variable, showing descriptions, current values, and defaults.

### 3. Or use non-interactive mode

```bash
makenv generate --ci --var DATABASE_URL=postgres://prod/db --var API_KEY=secret123
```

## Template Annotations

Add annotations in comments above or inline with variables:

| Annotation | Description | Example |
|------------|-------------|---------|
| `@required` | Value must be provided | `# @required` |
| `@type <type>` | Validate value type | `# @type number` |
| `@default <value>` | Default value if not provided | `# @default 3000` |
| `@enum v1,v2,v3` | Value must be one of listed options | `# @enum dev,staging,prod` |
| `@secret` | Mark as sensitive (shown as `***` in output) | `# @secret` |

### Supported Types

- `string` - Any value (default)
- `number` - Integer or float
- `boolean` - true/false/1/0/yes/no (normalized to true/false)
- `url` - Valid URL format
- `enum` - One of the specified values

## Commands

### `generate`

Generate or update `.env` files from a template.

```bash
makenv generate [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `-t, --template <path>` | Template file (auto-detects `sample.env` or `.env.example`) |
| `-o, --target <paths...>` | Output file(s) (default: `.env`) |
| `--non-interactive, --ci` | Non-interactive mode for CI/scripts |
| `-e, --var <vars...>` | Set variable value: `KEY=VALUE` |
| `--vars-file <path>` | JSON or `.env` file with values |
| `--backup / --no-backup` | Create backup before overwriting (default: yes) |
| `-n, --dry-run` | Preview changes without writing |
| `--output-json <path>` | Write JSON summary to file |
| `-q, --quiet` | Minimal output |

**Examples:**

```bash
# Interactive wizard (auto-detect template)
makenv generate

# Specify template and target
makenv generate -t .env.example -o .env

# CI mode with variable overrides
makenv generate --ci --var DATABASE_URL=postgres://prod/db

# Multiple targets
makenv generate -t sample.env -o .env -o .env.local

# Preview changes without writing
makenv generate --dry-run
```

### `validate`

Validate an `.env` file against a template.

```bash
makenv validate <template> [env-file]
```

**Examples:**

```bash
# Validate .env against template
makenv validate .env.example .env

# Default env file is .env
makenv validate sample.env
```

## Value Resolution Priority

When resolving variable values, the following priority is used (highest first):

1. CLI `--var` arguments
2. Values from `--vars-file`
3. User input from wizard
4. Existing values in target file
5. `@default` annotation
6. Template value (right side of `KEY=VALUE`)

## Development

### Building

```bash
npm run build
```

### Running Tests

```bash
npm test
```

### Watch Mode

```bash
npm run dev        # TypeScript watch
npm run test:watch # Test watch
```

## License

MIT
