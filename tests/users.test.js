import request from 'supertest';
import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';
import app from '../app.js';
import { db, dbConnect, dbDisconnect } from '../db/index.js';
import { users, products } from '../db/schema.js';

describe('User endpoints', () => {
    const password = 'P@ssw0rd';
    let cookie = null;
    let savedUser = null;

    beforeAll(async () => {
        await dbConnect();
        await db.delete(products);
        await db.delete(users);
    });

    afterAll(async () => {
        await db.delete(users);
        await db.delete(products);
        await dbDisconnect();
    });

    afterEach(async () => {
        if (savedUser) {
            await db.update(users).set({ cart: [] }).where(eq(users.id, savedUser.id));
            savedUser.cart = [];
        }
        await db.delete(products);
    });

    describe('GET /api/v1/user/profile', () => {
        it('should login registered user', async () => {
            const salt = await bcrypt.genSalt();
            const hashedPassword = await bcrypt.hash(password, salt);
            const [result] = await db.insert(users).values({
                firstName: 'Ashish',
                lastName: 'Something',
                email: 'testing@gmail.com',
                password: hashedPassword,
                address: 'Kathmandu',
                cart: [],
            });
            const [user] = await db
                .select()
                .from(users)
                .where(eq(users.id, result.insertId));
            savedUser = user;

            const response = await request(app)
                .post('/api/v1/auth/login')
                .send({
                    email: savedUser.email,
                    password,
                })
                .set('Accept', 'application/json');

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.user).toMatchObject({
                email: savedUser.email,
                firstName: savedUser.firstName,
                lastName: savedUser.lastName,
                address: savedUser.address,
                cart: [],
                occupation: null,
            });

            cookie = response.headers['set-cookie'][0].split(';')[0];
        });

        it('should get profile of user', async () => {
            const response = await request(app)
                .get('/api/v1/user/profile')
                .set('Cookie', [cookie]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.user).toMatchObject({
                email: savedUser.email,
                firstName: savedUser.firstName,
                lastName: savedUser.lastName,
                address: savedUser.address,
                cart: [],
                occupation: null,
            });
        });

        it('should throw error for profile without credentials', async () => {
            const response = await request(app).get('/api/v1/user/profile');

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Unauthorized');
        });
    });

    describe('GET /api/v1/user/cart', () => {
        it('should get cart of user', async () => {
            const cartItems = [
                { productId: 101, quantity: 1 },
                { productId: 102, quantity: 2 },
            ];
            await db.update(users).set({ cart: cartItems }).where(eq(users.id, savedUser.id));

            const response = await request(app)
                .get('/api/v1/user/cart')
                .set('Cookie', [cookie]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.cart.length).toBe(2);
            expect(response.body.cart[0]).toMatchObject({
                productId: 101,
                quantity: 1,
            });
            expect(response.body.cart[1]).toMatchObject({
                productId: 102,
                quantity: 2,
            });
        });

        it('should throw error for cart without credentials', async () => {
            const response = await request(app).get('/api/v1/user/cart');

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toBe('Unauthorized');
        });
    });

    describe('POST /api/v1/user/cart', () => {
        it('should add product to user cart', async () => {
            const [result] = await db.insert(products).values({
                name: 'Product 1',
                description: 'Description 1',
                cost: 10,
                imageUrl: 'https://example.com/image1.jpg',
                rating: 4.5,
                ratings: [
                    { userId: 1, value: 4 },
                    { userId: 2, value: 5 },
                ],
                quantity: 10,
                vendorId: 1234,
            });
            const savedProduct1Id = result.insertId;

            const response = await request(app)
                .post(`/api/v1/user/cart?id=${savedProduct1Id}`)
                .set('Cookie', [cookie]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.cart.length).toBe(1);
            expect(response.body.cart[0]).toMatchObject({
                productId: savedProduct1Id,
                quantity: 1,
            });
        });

        it('should throw error for invalid product id', async () => {
            const response = await request(app)
                .post('/api/v1/user/cart?id=999999')
                .set('Cookie', [cookie]);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(true);
            expect(response.body.error).toBe('Product not found');
        });
    });

    describe('DELETE /api/v1/user/cart', () => {
        it('should delete single quantity of product from user cart', async () => {
            const cartItems = [
                { productId: 101, quantity: 1 },
                { productId: 102, quantity: 2 },
            ];
            await db.update(users).set({ cart: cartItems }).where(eq(users.id, savedUser.id));

            const response = await request(app)
                .delete('/api/v1/user/cart?id=102')
                .set('Cookie', [cookie]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.cart.length).toBe(2);
            expect(response.body.cart[0]).toMatchObject({
                productId: 101,
                quantity: 1,
            });
            expect(response.body.cart[1]).toMatchObject({
                productId: 102,
                quantity: 1,
            });
        });

        it('should delete multiple quantity of product from user cart', async () => {
            const cartItems = [
                { productId: 101, quantity: 1 },
                { productId: 102, quantity: 2 },
            ];
            await db.update(users).set({ cart: cartItems }).where(eq(users.id, savedUser.id));

            const response = await request(app)
                .delete('/api/v1/user/cart?id=102&single=false')
                .set('Cookie', [cookie]);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.cart.length).toBe(1);
            expect(response.body.cart[0]).toMatchObject({
                productId: 101,
                quantity: 1,
            });
        });

        it('should throw error for product not in user cart', async () => {
            const cartItems = [{ productId: 101, quantity: 1 }];
            await db.update(users).set({ cart: cartItems }).where(eq(users.id, savedUser.id));

            const response = await request(app)
                .delete('/api/v1/user/cart?id=102&single=false')
                .set('Cookie', [cookie]);

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(true);
            expect(response.body.error).toBe('Product not found in cart');
        });
    });
});
