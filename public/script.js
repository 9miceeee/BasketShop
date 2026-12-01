const status = document.getElementById('server-status');
const productsContainer = document.getElementById('products');
const productSearch = document.getElementById('product-search');
const categoryFilter = document.getElementById('category-filter');
const resetFilters = document.getElementById('reset-filters');
const cartItems = document.getElementById('cart-items');
const cartCount = document.getElementById('cart-count');
const cartTotal = document.getElementById('cart-total');
const ordersList = document.getElementById('orders-list');
const checkoutButton = document.getElementById('checkout-button');

const checkoutModal = document.getElementById('checkout-modal');
const checkoutForm = document.getElementById('checkout-form');
const checkoutFormContainer = document.getElementById('checkout-form-container');
const checkoutSuccess = document.getElementById('checkout-success');

const authForms = document.getElementById('auth-forms');
const accountInfo = document.getElementById('account-info');
const authMessage = document.getElementById('auth-message');
const accountLink = document.getElementById('account-link');

let products = [];
let cart = JSON.parse(localStorage.getItem('basketshop-cart') || '[]');
let currentUser = null;

// Проверяем количество товаров после загрузки корзины
cart = cart.map(item => ({
    ...item,
    quantity: Math.min(5, Math.max(1, Number(item.quantity) || 1))
}));

// Запросы к серверу
async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: 'same-origin',
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || 'Произошла ошибка');
    }

    return data;
}

// Переключение разделов
function showPage(page) {
    document.querySelectorAll('.page-section').forEach(section => {
        section.hidden = section.dataset.page !== page;
    });

    document.querySelectorAll('[data-page-link]').forEach(link => {
        link.classList.toggle('active', link.dataset.pageLink === page);
    });

    if (page === 'cart') renderCart();
    if (page === 'orders') renderOrders();
}

function handleNavigation() {
    const page = location.hash.replace('#', '') || 'home';
    const allowedPages = ['home', 'catalog', 'cart', 'orders', 'account'];

    showPage(allowedPages.includes(page) ? page : 'home');
}

window.addEventListener('hashchange', handleNavigation);

// Корзина
function saveCart() {
    localStorage.setItem('basketshop-cart', JSON.stringify(cart));
    updateCartCount();
}

function updateCartCount() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartCount.textContent = count;
}

function addToCart(product) {
    const existing = cart.find(
        item => Number(item.ID_PRODUCT) === Number(product.ID_PRODUCT)
    );

    if (existing) {
        if (existing.quantity >= 5) {
            showToast('Максимум 5 штук одного товара');
            return;
        }

        existing.quantity++;
    } else {
        cart.push({
            ID_PRODUCT: product.ID_PRODUCT,
            NAME: product.NAME,
            PRICE: Number(product.PRICE),
            IMAGE_URL: product.IMAGE_URL,
            quantity: 1
        });
    }

    saveCart();
    showToast('Товар добавлен в корзину');
}

// Изменение количества товара
function changeQuantity(productId, change) {
    const item = cart.find(
        item => Number(item.ID_PRODUCT) === Number(productId)
    );

    if (!item) return;

    const newQuantity = item.quantity + change;

    if (newQuantity > 5) {
        showToast('Максимум 5 штук одного товара');
        return;
    }

    if (newQuantity <= 0) {
        removeFromCart(productId);
        return;
    }

    item.quantity = newQuantity;

    saveCart();
    renderCart();
}

// Полное удаление товара
function removeFromCart(productId) {
    cart = cart.filter(
        item => Number(item.ID_PRODUCT) !== Number(productId)
    );

    saveCart();
    renderCart();
    showToast('Товар удалён из корзины');
}

// Уведомления
function showToast(message) {
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');

    toastMessage.textContent = message;
    toast.classList.add('show');

    clearTimeout(window.toastTimer);

    window.toastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 2500);
}

// Загрузка каталога
async function loadProducts() {
    try {
        products = await apiRequest('/api/products');

        status.textContent = `Товаров в каталоге: ${products.length}`;
        renderProducts();
    } catch (error) {
        status.textContent = 'Не удалось загрузить товары';
        console.error(error);
    }
}

// Отображение товаров

function renderProducts() {
    productsContainer.innerHTML = '';

    const searchText = productSearch.value.trim().toLowerCase();
    const selectedCategory = categoryFilter.value.toLowerCase();

    const filteredProducts = products.filter(product => {
        const name = (product.NAME || '').toLowerCase();
        const brand = (product.BRAND_NAME || '').toLowerCase();
        const description = (product.DESCRIPTION || '').toLowerCase();
        const category = (product.CATEGORY_NAME || '').toLowerCase();

        const matchesSearch =
            name.includes(searchText) ||
            brand.includes(searchText) ||
            description.includes(searchText);

        const matchesCategory =
            !selectedCategory || category === selectedCategory;

        return matchesSearch && matchesCategory;
    });

    status.textContent =
        `Показано товаров: ${filteredProducts.length} из ${products.length}`;

    if (filteredProducts.length === 0) {
        productsContainer.innerHTML =
            '<p class="empty-message">Товары не найдены.</p>';
        return;
    }

    filteredProducts.forEach(product => {
        const card = document.createElement('article');
        card.className = 'product-card';

        const image = document.createElement('img');
        image.src = product.IMAGE_URL || 'https://placehold.co/400x500?text=5x5';
        image.alt = product.NAME;
        image.onerror = () => {
            image.src = 'https://placehold.co/400x500?text=No+Image';
        };

        const brand = document.createElement('p');
        brand.className = 'brand';
        brand.textContent = product.BRAND_NAME || '5×5';

        const name = document.createElement('h3');
        name.textContent = product.NAME;

        const description = document.createElement('p');
        description.className = 'description';
        description.textContent = product.DESCRIPTION || '';

        const category = document.createElement('p');
        category.className = 'category';
        category.textContent = product.CATEGORY_NAME || '';

        const price = document.createElement('p');
        price.className = 'price';
        price.textContent =
            `${Number(product.PRICE).toLocaleString('ru-RU')} ₽`;

        const button = document.createElement('button');
        button.className = 'primary-button';
        button.textContent = 'В корзину';
        button.addEventListener('click', () => addToCart(product));

        card.append(image, brand, name, description, category, price, button);
        productsContainer.appendChild(card);
    });
}
// Поиск и фильтрация товаров
productSearch.addEventListener('input', renderProducts);

categoryFilter.addEventListener('change', renderProducts);

resetFilters.addEventListener('click', () => {
    productSearch.value = '';
    categoryFilter.value = '';
    renderProducts();
});
// Отображение корзины
function renderCart() {
    cartItems.innerHTML = '';

    if (cart.length === 0) {
        cartItems.innerHTML =
            '<p class="empty-message">Корзина пока пуста.</p>';
        cartTotal.textContent = 'Итого: 0 ₽';
        return;
    }

    let total = 0;

    cart.forEach(item => {
        total += Number(item.PRICE) * item.quantity;

        const row = document.createElement('div');
        row.className = 'cart-item';

        const info = document.createElement('div');
        info.className = 'cart-item-info';

        const name = document.createElement('h3');
        name.textContent = item.NAME;

        const price = document.createElement('p');
        price.textContent =
            `${Number(item.PRICE).toLocaleString('ru-RU')} ₽ за шт.`;

        const itemTotal = document.createElement('p');
        itemTotal.className = 'price';
        itemTotal.textContent =
            `Сумма: ${(Number(item.PRICE) * item.quantity).toLocaleString('ru-RU')} ₽`;

        info.append(name, price, itemTotal);

        // Кнопки изменения количества
        const controls = document.createElement('div');
        controls.className = 'quantity-controls';

        const minusButton = document.createElement('button');
        minusButton.type = 'button';
        minusButton.className = 'quantity-button';
        minusButton.textContent = '−';
        minusButton.addEventListener('click', () => {
            changeQuantity(item.ID_PRODUCT, -1);
        });

        const quantity = document.createElement('span');
        quantity.className = 'quantity';
        quantity.textContent = item.quantity;

        const plusButton = document.createElement('button');
        plusButton.type = 'button';
        plusButton.className = 'quantity-button';
        plusButton.textContent = '+';
        plusButton.disabled = item.quantity >= 5;
        plusButton.addEventListener('click', () => {
            changeQuantity(item.ID_PRODUCT, 1);
        });

        controls.append(minusButton, quantity, plusButton);

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'remove-button';
        removeButton.textContent = 'Удалить';
        removeButton.addEventListener('click', () => {
            removeFromCart(item.ID_PRODUCT);
        });

        row.append(info, controls, removeButton);
        cartItems.appendChild(row);
    });

    cartTotal.textContent =
        `Итого: ${total.toLocaleString('ru-RU')} ₽`;
}

// Проверка авторизации
async function checkAuth() {
    try {
        const data = await apiRequest('/api/auth/me');
        currentUser = data.user;
    } catch {
        currentUser = null;
    }

    renderAccount();
}

// Отображение личного кабинета
function renderAccount() {
    if (currentUser) {
        authForms.hidden = true;
        accountInfo.hidden = false;

        document.getElementById('user-name').textContent =
            `${currentUser.firstName || ''} ${currentUser.lastName || ''}`;

        document.getElementById('user-email').textContent =
            currentUser.email;

        accountLink.textContent = 'Мой аккаунт';
    } else {
        authForms.hidden = false;
        accountInfo.hidden = true;

        accountLink.textContent = 'Войти';
    }
}

// Вход и регистрация
async function handleAuth(form, url) {
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    try {
        const result = await apiRequest(url, {
            method: 'POST',
            body: JSON.stringify(data)
        });

        currentUser = result.user;
        renderAccount();
        form.reset();

        authMessage.textContent = '';
        showToast(result.message);

        if (location.hash === '#orders') {
            renderOrders();
        }
    } catch (error) {
        authMessage.textContent = error.message;
        showToast(error.message);
    }
}

document.getElementById('login-form').addEventListener('submit', event => {
    event.preventDefault();
    handleAuth(event.target, '/api/auth/login');
});

document.getElementById('register-form').addEventListener('submit', event => {
    event.preventDefault();
    handleAuth(event.target, '/api/auth/register');
});

// Выход
document.getElementById('logout-button').addEventListener('click', async () => {
    try {
        const result = await apiRequest('/api/auth/logout', {
            method: 'POST'
        });

        currentUser = null;
        renderAccount();
        showToast(result.message);

        location.hash = 'home';
    } catch (error) {
        showToast(error.message);
    }
});

// Оформление заказа
function closeCheckoutModal() {
    checkoutModal.hidden = true;
}

checkoutButton.addEventListener('click', () => {
    if (cart.length === 0) {
        renderCart();
        showToast('Сначала добавьте товары в корзину');
        return;
    }

    if (!currentUser) {
        showToast('Для оформления заказа войдите в аккаунт');
        location.hash = 'account';
        return;
    }

    checkoutForm.reset();

    document.getElementById('customer-phone').value =
        currentUser.phone || '';

    checkoutFormContainer.hidden = false;
    checkoutSuccess.hidden = true;
    checkoutModal.hidden = false;
});

document.getElementById('close-modal')
    .addEventListener('click', closeCheckoutModal);

document.getElementById('success-close').addEventListener('click', () => {
    closeCheckoutModal();
    location.hash = 'orders';
});

checkoutModal.addEventListener('click', event => {
    if (event.target === checkoutModal) {
        closeCheckoutModal();
    }
});

// Отправка заказа на сервер
checkoutForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (cart.length === 0 || !currentUser) return;

    const data = {
        phone: document.getElementById('customer-phone').value.trim(),

        address: {
            city: document.getElementById('customer-city').value.trim(),
            street: document.getElementById('customer-street').value.trim(),
            house: document.getElementById('customer-house').value.trim(),
            apartment: document.getElementById('customer-apartment').value.trim(),
            postalCode: document.getElementById('customer-postal-code').value.trim()
        },

        deliveryMethod: document.getElementById('delivery-method').value,
        paymentMethod: document.getElementById('payment-method').value,

        items: cart.map(item => ({
            ID_PRODUCT: item.ID_PRODUCT,
            quantity: item.quantity
        }))
    };

    const submitButton = checkoutForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    try {
        const result = await apiRequest('/api/orders', {
            method: 'POST',
            body: JSON.stringify(data)
        });

        cart = [];
        saveCart();
        renderCart();

        checkoutFormContainer.hidden = true;
        checkoutSuccess.hidden = false;

        showToast(`Заказ №${result.order.ID_ORDER} сохранён`);
    } catch (error) {
        showToast(error.message);
        alert(error.message);
    } finally {
        submitButton.disabled = false;
    }
});

// Экранирование текста в истории заказов
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[char]);
}

// Загрузка истории заказов с сервера
async function renderOrders() {
    ordersList.innerHTML = '';

    if (!currentUser) {
        ordersList.innerHTML =
            '<p class="empty-message">Войдите в аккаунт, чтобы посмотреть свои заказы.</p>';
        return;
    }

    ordersList.innerHTML =
        '<p class="empty-message">Загружаем заказы...</p>';

    try {
        const orders = await apiRequest('/api/orders');

        ordersList.innerHTML = '';

        if (orders.length === 0) {
            ordersList.innerHTML =
                '<p class="empty-message">У вас пока нет заказов.</p>';
            return;
        }

        orders.forEach(order => {
            const card = document.createElement('div');
            card.className = 'order-card';

            const date = order.CREATED_AT
                ? new Date(order.CREATED_AT).toLocaleString('ru-RU')
                : 'Не указана';

            const itemsText = (order.ITEMS || [])
                .map(item =>
                    `${escapeHtml(item.NAME)} × ${item.QUANTITY}`
                )
                .join(', ');

            card.innerHTML = `
                <h3>Заказ №${escapeHtml(order.ID_ORDER)}</h3>
                <p>Дата: ${escapeHtml(date)}</p>
                <p>Статус: ${escapeHtml(order.STATUS)}</p>
                <p>Адрес доставки: ${escapeHtml(order.ADDRESS)}</p>
                <p>Способ доставки: ${escapeHtml(order.DELIVERY_METHOD || 'Не указан')}</p>
                <p>Способ оплаты: ${escapeHtml(order.PAYMENT_METHOD || 'Не указан')}</p>
                <p>Товары: ${itemsText}</p>
                <p class="price">Сумма: ${Number(order.TOTAL_AMOUNT).toLocaleString('ru-RU')} ₽</p>
            `;

            ordersList.appendChild(card);
        });
    } catch (error) {
        ordersList.innerHTML = '';

        const message = document.createElement('p');
        message.className = 'empty-message';
        message.textContent = error.message;

        ordersList.appendChild(message);
    }
}

// Запуск сайта
async function init() {
    updateCartCount();
    handleNavigation();

    await Promise.all([
        loadProducts(),
        checkAuth()
    ]);

    if (location.hash === '#orders') {
        renderOrders();
    }
}

init();
