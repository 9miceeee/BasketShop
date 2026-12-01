const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('./db');

const app = express();

app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
});

const JWT_SECRET = process.env.JWT_SECRET;
const CUSTOMER_ROLE_ID = 1;
const COOKIE_NAME = 'basketshop-token';

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
};

function createToken(user) {
    if (!JWT_SECRET) {
        throw new Error('В .env не задан JWT_SECRET');
    }

    return jwt.sign(
        {
            id: user.ID_USER,
            email: user.EMAIL
        },
        JWT_SECRET,
        { expiresIn: '7d' }
    );
}

function authRequired(req, res, next) {
    const token = req.cookies[COOKIE_NAME];

    if (!token || !JWT_SECRET) {
        return res.status(401).json({
            error: 'Для выполнения действия необходимо войти в аккаунт'
        });
    }

    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch {
        res.clearCookie(COOKIE_NAME, cookieOptions);
        return res.status(401).json({
            error: 'Срок действия авторизации истёк. Войдите снова'
        });
    }
}

function publicUser(user) {
    return {
        id: user.ID_USER,
        email: user.EMAIL,
        firstName: user.FIRST_NAME,
        lastName: user.LAST_NAME,
        phone: user.PHONE
    };
}

// Проверка сервера
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', project: '5×5' });
});

// Получение товаров
app.get('/api/products', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                p."ID_PRODUCT",
                p."NAME",
                p."DESCRIPTION",
                p."PRICE",
                p."IMAGE_URL",
                c."NAME" AS "CATEGORY_NAME",
                b."NAME" AS "BRAND_NAME"
            FROM "PRODUCTS" p
            INNER JOIN "CATEGORIES" c
                ON p."ID_CATEGORY" = c."ID_CATEGORY"
            LEFT JOIN "BRANDS" b
                ON p."ID_BRAND" = b."ID_BRAND"
            WHERE p."IS_ACTIVE" = TRUE
            ORDER BY p."ID_PRODUCT";
        `);

        res.json(result.rows);
    } catch (error) {
        console.error('Ошибка получения товаров:', error.message);
        res.status(500).json({ error: 'Не удалось загрузить товары' });
    }
});

// Регистрация
app.post('/api/auth/register', async (req, res) => {
    try {
        const {
            firstName,
            lastName,
            email,
            password,
            phone
        } = req.body;

        if (!firstName || !lastName || !email || !password) {
            return res.status(400).json({
                error: 'Заполните имя, фамилию, email и пароль'
            });
        }

        if (String(password).length < 8) {
            return res.status(400).json({
                error: 'Пароль должен содержать не менее 8 символов'
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();

        const existingUser = await pool.query(
            'SELECT "ID_USER" FROM "USERS" WHERE LOWER("EMAIL") = $1',
            [normalizedEmail]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: 'Пользователь с таким email уже зарегистрирован'
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO "USERS"
                ("ID_ROLE", "EMAIL", "PASSWORD_HASH", "FIRST_NAME", "LAST_NAME", "PHONE")
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING "ID_USER", "EMAIL", "FIRST_NAME", "LAST_NAME", "PHONE"`,
            [
                CUSTOMER_ROLE_ID,
                normalizedEmail,
                passwordHash,
                String(firstName).trim(),
                String(lastName).trim(),
                phone ? String(phone).trim() : null
            ]
        );

        const user = result.rows[0];
        res.cookie(COOKIE_NAME, createToken(user), cookieOptions);

        res.status(201).json({
            message: 'Регистрация прошла успешно',
            user: publicUser(user)
        });
    } catch (error) {
        console.error('Ошибка регистрации:', error.message);
        res.status(500).json({ error: 'Не удалось зарегистрировать пользователя' });
    }
});

// Вход
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: 'Введите email и пароль'
            });
        }

        const result = await pool.query(
            `SELECT "ID_USER", "EMAIL", "PASSWORD_HASH",
                    "FIRST_NAME", "LAST_NAME", "PHONE"
             FROM "USERS"
             WHERE LOWER("EMAIL") = $1`,
            [String(email).trim().toLowerCase()]
        );

        const user = result.rows[0];

        if (!user || !(await bcrypt.compare(password, user.PASSWORD_HASH))) {
            return res.status(401).json({
                error: 'Неверный email или пароль'
            });
        }

        res.cookie(COOKIE_NAME, createToken(user), cookieOptions);

        res.json({
            message: 'Вход выполнен',
            user: publicUser(user)
        });
    } catch (error) {
        console.error('Ошибка входа:', error.message);
        res.status(500).json({ error: 'Не удалось выполнить вход' });
    }
});

// Выход
app.post('/api/auth/logout', (req, res) => {
    res.clearCookie(COOKIE_NAME, cookieOptions);
    res.json({ message: 'Вы вышли из аккаунта' });
});

// Информация о текущем пользователе
app.get('/api/auth/me', authRequired, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT "ID_USER", "EMAIL", "FIRST_NAME", "LAST_NAME", "PHONE"
             FROM "USERS"
             WHERE "ID_USER" = $1`,
            [req.user.id]
        );

        if (!result.rows[0]) {
            res.clearCookie(COOKIE_NAME, cookieOptions);
            return res.status(401).json({ error: 'Пользователь не найден' });
        }

        res.json({ user: publicUser(result.rows[0]) });
    } catch (error) {
        console.error('Ошибка получения пользователя:', error.message);
        res.status(500).json({ error: 'Не удалось получить данные пользователя' });
    }
});

// Создание заказа
app.post('/api/orders', authRequired, async (req, res) => {
    const client = await pool.connect();

    try {
        const {
            items,
            phone,
            address,
            deliveryMethod,
            paymentMethod
        } = req.body;

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Корзина пуста' });
        }

        if (!address || !address.city || !address.street) {
            return res.status(400).json({
                error: 'Укажите город и улицу доставки'
            });
        }

        const userId = req.user.id;
        const productIds = [...new Set(
            items.map(item => Number(item.ID_PRODUCT))
        )];

        if (
            productIds.some(id => !Number.isInteger(id) || id <= 0) ||
            items.some(item =>
                !Number.isInteger(Number(item.quantity)) ||
                Number(item.quantity) < 1 ||
                Number(item.quantity) > 100
            )
        ) {
            return res.status(400).json({ error: 'Некорректные товары или количество' });
        }

        await client.query('BEGIN');

        const productsResult = await client.query(
            `SELECT "ID_PRODUCT", "NAME", "PRICE"
             FROM "PRODUCTS"
             WHERE "ID_PRODUCT" = ANY($1::int[])
               AND "IS_ACTIVE" = TRUE`,
            [productIds]
        );

        const productMap = new Map(
            productsResult.rows.map(product => [
                Number(product.ID_PRODUCT),
                product
            ])
        );

        if (productMap.size !== productIds.length) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                error: 'Один или несколько товаров больше недоступны'
            });
        }

        let total = 0;

        for (const item of items) {
            const product = productMap.get(Number(item.ID_PRODUCT));
            total += Number(product.PRICE) * Number(item.quantity);
        }

        const addressResult = await client.query(
            `INSERT INTO "ADDRESSES"
                ("ID_USER", "CITY", "STREET", "HOUSE", "APARTMENT", "POSTAL_CODE", "IS_DEFAULT")
             VALUES ($1, $2, $3, $4, $5, $6, FALSE)
             RETURNING "ID_ADDRESS"`,
            [
                userId,
                String(address.city).trim(),
                String(address.street).trim(),
                address.house ? String(address.house).trim() : null,
                address.apartment ? String(address.apartment).trim() : null,
                address.postalCode ? String(address.postalCode).trim() : null
            ]
        );

        const orderResult = await client.query(
            `INSERT INTO "ORDERS"
                ("ID_USER", "ID_ADDRESS", "STATUS", "TOTAL_AMOUNT",
                 "DELIVERY_METHOD", "PAYMENT_METHOD", "CREATED_AT")
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             RETURNING "ID_ORDER", "TOTAL_AMOUNT", "STATUS", "CREATED_AT"`,
            [
                userId,
                addressResult.rows[0].ID_ADDRESS,
                'Новый',
                total,
                deliveryMethod || 'Доставка',
                paymentMethod || 'При получении'
            ]
        );

        const order = orderResult.rows[0];

        for (const item of items) {
            const product = productMap.get(Number(item.ID_PRODUCT));

            await client.query(
                `INSERT INTO "ORDER_ITEMS"
                    ("ID_ORDER", "ID_PRODUCT", "ID_SIZE", "QUANTITY", "PRICE_AT_PURCHASE")
                 VALUES ($1, $2, NULL, $3, $4)`,
                [
                    order.ID_ORDER,
                    product.ID_PRODUCT,
                    Number(item.quantity),
                    product.PRICE
                ]
            );
        }

        await client.query('COMMIT');

        res.status(201).json({
            message: 'Заказ успешно оформлен',
            order
        });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Ошибка оформления заказа:', error.message);
        res.status(500).json({ error: 'Не удалось оформить заказ' });
    } finally {
        client.release();
    }
});

// История заказов текущего пользователя
app.get('/api/orders', authRequired, async (req, res) => {
    try {
        const ordersResult = await pool.query(
            `SELECT
                o."ID_ORDER",
                o."STATUS",
                o."TOTAL_AMOUNT",
                o."CREATED_AT",
                o."DELIVERY_METHOD",
                o."PAYMENT_METHOD",
                a."CITY",
                a."STREET",
                a."HOUSE",
                a."APARTMENT",
                a."POSTAL_CODE"
             FROM "ORDERS" o
             INNER JOIN "ADDRESSES" a
                ON o."ID_ADDRESS" = a."ID_ADDRESS"
             WHERE o."ID_USER" = $1
             ORDER BY o."CREATED_AT" DESC, o."ID_ORDER" DESC`,
            [req.user.id]
        );

        const orderIds = ordersResult.rows.map(order => order.ID_ORDER);
        let items = [];

        if (orderIds.length > 0) {
            const itemsResult = await pool.query(
                `SELECT
                    oi."ID_ORDER",
                    oi."ID_PRODUCT",
                    oi."QUANTITY",
                    oi."PRICE_AT_PURCHASE",
                    p."NAME"
                 FROM "ORDER_ITEMS" oi
                 INNER JOIN "PRODUCTS" p
                    ON oi."ID_PRODUCT" = p."ID_PRODUCT"
                 WHERE oi."ID_ORDER" = ANY($1::int[])`,
                [orderIds]
            );

            items = itemsResult.rows;
        }

        const orders = ordersResult.rows.map(order => ({
            ...order,
            ADDRESS: [
                order.CITY,
                order.STREET,
                order.HOUSE,
                order.APARTMENT
            ].filter(Boolean).join(', '),
            ITEMS: items
                .filter(item => item.ID_ORDER === order.ID_ORDER)
                .map(item => ({
                    ID_PRODUCT: item.ID_PRODUCT,
                    NAME: item.NAME,
                    QUANTITY: item.QUANTITY,
                    PRICE: item.PRICE_AT_PURCHASE
                }))
        }));

        res.json(orders);
    } catch (error) {
        console.error('Ошибка получения заказов:', error.message);
        res.status(500).json({ error: 'Не удалось загрузить заказы' });
    }
});

// SEO-файлы
app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    res.send(
        'User-agent: *\nDisallow: /api/\nSitemap: https://basketshop.localhost/sitemap.xml'
    );
});

app.get('/sitemap.xml', (req, res) => {
    res.type('application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>https://basketshop.localhost/</loc>
        <lastmod>2026-10-28</lastmod>
    </url>
</urlset>`);
});

app.use(express.static(path.join(__dirname, 'public')));

module.exports = app;
