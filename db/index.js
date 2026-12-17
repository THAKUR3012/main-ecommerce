import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import * as schema from './schema.js';
import dotenv from 'dotenv';

dotenv.config();

let pool = null;
let dbInstance = null;

const createPoolInstance = () => {
    const commonOptions = {
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
    };

    if (process.env.MYSQL_SOCKET) {
        return mysql.createPool({
            socketPath: process.env.MYSQL_SOCKET,
            user: process.env.MYSQL_USER || 'root',
            password: process.env.MYSQL_PASSWORD || '',
            database: process.env.MYSQL_DATABASE || 'ecommerce',
            ...commonOptions,
        });
    }

    if (process.env.DATABASE_URL) {
        const parsedUrl = new URL(process.env.DATABASE_URL);
        if (!parsedUrl.searchParams.has('allowPublicKeyRetrieval') && !parsedUrl.searchParams.has('ssl')) {
            parsedUrl.searchParams.set('allowPublicKeyRetrieval', 'true');
        }
        return mysql.createPool({
            uri: parsedUrl.toString(),
            ...commonOptions,
        });
    }

    return mysql.createPool({
        host: process.env.MYSQL_HOST || 'localhost',
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER || 'root',
        password: process.env.MYSQL_PASSWORD || '',
        database: process.env.MYSQL_DATABASE || 'ecommerce',
        allowPublicKeyRetrieval: true,
        ...commonOptions,
    });
};

export const getPool = () => {
    if (!pool) {
        pool = createPoolInstance();
    }
    return pool;
};

export const getDb = () => {
    if (!dbInstance) {
        dbInstance = drizzle(getPool(), { schema, mode: 'default' });
    }
    return dbInstance;
};

export const dbConnect = async () => {
    const currentPool = getPool();
    const connection = await currentPool.getConnection();
    connection.release();
    console.log('MySQL connection established successfully');
    return getDb();
};

export const dbDisconnect = async () => {
    if (pool) {
        await pool.end();
        pool = null;
        dbInstance = null;
    }
};

export const db = new Proxy(
    {},
    {
        get(_, prop) {
            const instance = getDb();
            const value = instance[prop];
            return typeof value === 'function' ? value.bind(instance) : value;
        },
    }
);

export default db;
