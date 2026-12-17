import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const getDatabaseUrl = () => {
    const rawUrl = process.env.DATABASE_URL || 'mysql://root:password@localhost:3306/ecommerce';
    const parsedUrl = new URL(rawUrl);
    if (!parsedUrl.searchParams.has('allowPublicKeyRetrieval') && !parsedUrl.searchParams.has('ssl')) {
        parsedUrl.searchParams.set('allowPublicKeyRetrieval', 'true');
    }
    return parsedUrl.toString();
};

export default defineConfig({
    out: './drizzle',
    schema: './db/schema.js',
    dialect: 'mysql',
    dbCredentials: {
        url: getDatabaseUrl(),
    },
});
