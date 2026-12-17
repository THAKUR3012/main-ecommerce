import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { db, dbConnect, dbDisconnect } from '../db/index.js';
import { admins, users, products, orders } from '../db/schema.js';

dotenv.config();

await dbConnect();
await db.delete(orders);
await db.delete(products);
await db.delete(users);
await db.delete(admins);

const salt = await bcrypt.genSalt();
const hashedPassword = await bcrypt.hash('P@ssw0rd', salt);

await db.insert(admins).values([
    {
        name: 'Super',
        email: 'super-admin@gmail.com',
        password: hashedPassword,
        role: 'Super-admin',
    },
    {
        name: 'Admin',
        email: 'admin@gmail.com',
        password: hashedPassword,
        role: 'Admin',
    },
    {
        name: 'Vendor',
        email: 'vendor@gmail.com',
        password: hashedPassword,
        role: 'Vendor',
    },
    {
        name: 'Dispatcher',
        email: 'dispatcher@gmail.com',
        password: hashedPassword,
        role: 'Dispatcher',
    },
]);

const savedAdmins = await db.select().from(admins);
const vendorAdmin = savedAdmins.find((a) => a.role === 'Vendor');

await db.insert(users).values([
    {
        firstName: 'User1',
        lastName: 'Something',
        email: 'user1@gmail.com',
        password: hashedPassword,
        address: 'Kathmandu',
        occupation: 'Student',
        cart: [],
    },
    {
        firstName: 'User2',
        lastName: 'Something',
        email: 'user2@gmail.com',
        password: hashedPassword,
        address: 'Chennai',
        occupation: 'Student',
        cart: [],
    },
]);

const savedUsers = await db.select().from(users);

await db.insert(products).values([
    {
        name: 'Book',
        description: 'Description 1',
        cost: 500,
        imageUrl:
            'https://img.freepik.com/free-photo/book-composition-with-open-book_23-2147690555.jpg?w=1060&t=st=1696851422~exp=1696852022~hmac=8bd793323bcc6bab5d0da89b78cbac9e3474c18cf448e53ad1e87c7da0265f5e',
        rating: 4.5,
        ratings: [
            { userId: savedUsers[0].id, value: 4 },
            { userId: savedUsers[1].id, value: 5 },
        ],
        quantity: 50,
        vendorId: vendorAdmin.id,
    },
    {
        name: 'Plant',
        description: 'Description 1',
        cost: 200,
        imageUrl:
            'https://www.collinsdictionary.com/images/full/plant_108417266_1000.jpg?version=4.0.333',
        rating: 4,
        ratings: [
            { userId: savedUsers[0].id, value: 3 },
            { userId: savedUsers[1].id, value: 5 },
        ],
        quantity: 10,
        vendorId: vendorAdmin.id,
    },
    {
        name: 'Candle',
        description: 'Description 1',
        cost: 100,
        imageUrl:
            'https://wmcd.b-cdn.net/wp-content/uploads/wallmantra-candles-fragrances-lavender-clear-glass-scented-candle-31082681401510.jpg',
        rating: 4,
        ratings: [{ userId: savedUsers[1].id, value: 4 }],
        quantity: 100,
        vendorId: vendorAdmin.id,
    },
]);

await dbDisconnect();
