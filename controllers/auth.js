import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import logger from '../services/logger.js';
import { createAPIError } from '../utils/APIError.js';

/* CREATE TOKEN */
export const createToken = (id) => {
    return jwt.sign(
        {
            user_id: id,
        },
        process.env.JWT_SECRET,
        {
            expiresIn: '7d',
            algorithm: 'HS512',
        }
    );
};

/* REGISTER */
export const register = async (req, res, next) => {
    try {
        const { firstName, lastName, email, password, address, occupation } = req.body;

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            logger.error(`Error while registering user: ${errors.array()}`);
            return next(createAPIError(400, false, '', errors.array()));
        }

        const [existingUser] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, email))
            .limit(1);

        if (existingUser) {
            logger.error(`User already exists for email ${email}`);
            return next(createAPIError(400, false, 'User already exists'));
        }

        const salt = await bcrypt.genSalt();
        const hashedPassword = await bcrypt.hash(password, salt);

        await db.insert(users).values({
            firstName,
            lastName,
            email,
            password: hashedPassword,
            address,
            occupation: occupation ?? null,
            cart: [],
        });

        logger.info(`User ${email} registered successfully`);
        res.status(201).json({ success: true, message: 'User created successfully' });
    } catch (err) {
        logger.error(`Error while registering user: ${err.message}`);
        next(err);
    }
};

/* LOGIN */
export const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            logger.error(`Error while logging in user: ${errors.array()}`);
            return next(createAPIError(400, false, '', errors.array()));
        }

        const [user] = await db
            .select({
                id: users.id,
                firstName: users.firstName,
                lastName: users.lastName,
                email: users.email,
                password: users.password,
                cart: users.cart,
                address: users.address,
                occupation: users.occupation,
            })
            .from(users)
            .where(eq(users.email, email))
            .limit(1);

        if (!user) {
            logger.error(`User not found for email ${email}`);
            return next(createAPIError(400, false, 'User not found'));
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            logger.error(`Invalid credentials for user ${email}`);
            return next(createAPIError(400, false, 'Invalid credentials'));
        }

        const token = createToken(user.id);
        const { password: _password, ...userData } = user;

        const options = {
            expires: new Date(Date.now() + 7 * 24 * 3600 * 1000),
            httpOnly: true,
            sameSite: 'Strict',
            secure: true,
            signed: true,
        };

        logger.info(`User ${email} logged in successfully`);
        res.status(200).cookie('token', token, options).json({ success: true, user: userData });
    } catch (err) {
        logger.error(`Error while logging in user: ${err.message}`);
        next(err);
    }
};

/* LOGOUT */
export const logout = async (req, res, next) => {
    try {
        const options = {
            expires: new Date(Date.now()),
            httpOnly: true,
            sameSite: 'Strict',
            secure: true,
            signed: true,
        };
        logger.info(`User ${req.user.user_id} logged out successfully`);
        res.status(200).cookie('token', '', options).json({ success: true });
    } catch (err) {
        logger.error(`Error while logging out user: ${err.message}`);
        next(err);
    }
};
