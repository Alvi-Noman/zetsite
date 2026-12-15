import { config } from 'dotenv';
import { z } from 'zod';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function findWorkspaceRoot(startDir) {
    let dir = startDir;
    while (dir !== path.parse(dir).root) {
        if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
            return dir;
        }
        dir = path.dirname(dir);
    }
    return startDir;
}

const workspaceRoot = findWorkspaceRoot(__dirname);
const nodeEnv = process.env.NODE_ENV || 'development';

const envFiles = [
    `.env.${nodeEnv}.local`,
    `.env.local`,
    `.env.${nodeEnv}`,
    '.env'
];

for (const file of envFiles) {
    const filePath = path.resolve(workspaceRoot, file);
    if (fs.existsSync(filePath)) {
        config({ path: filePath });
    }
}

const envSchema = z.object({
    PORT: z.string().optional(),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
    NODE_ENV: z.string().optional(),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}
// Production safety: the placeholder secret from .env.example / docker-compose
// is public, and anyone who knows it can forge a login for any store.
const PLACEHOLDER_SECRETS = new Set(['super-secret-key-change-me', 'change-me', 'secret']);
if (parsed.success && parsed.data.NODE_ENV === 'production') {
    const problems = [];
    if (PLACEHOLDER_SECRETS.has(parsed.data.JWT_SECRET) || parsed.data.JWT_SECRET.length < 32) {
      problems.push('JWT_SECRET must be a random value of at least 32 characters (e.g. `openssl rand -hex 32`)');
    }
    if (problems.length) {
      console.error('❌ Refusing to start in production:\n - ' + problems.join('\n - '));
      process.exit(1);
    }
}

export const env = parsed.data;
