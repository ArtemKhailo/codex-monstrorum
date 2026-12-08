# Codex Monstrorum

**Seek. Study. Forge.** — веб-довідник монстрів для D&D 5e. Курсовий проєкт з дисципліни «Front-end розробка», Хайло Артем, КМ-42.

Дані про офіційних монстрів беруться з відкритого [D&D 5e API](https://www.dnd5eapi.co) (SRD 5.1, CC BY 4.0).

## Структура

```
codex-monstrorum/
├── docs/
│   └── lab1/            звіт ЛР1, схема навігації, ескіз, ієрархія сторінок, концепт стилю
├── app/                 ЛР4: React + Redux Toolkit (Vite) — живі сторінки з D&D 5e API
│   ├── home.html        головна: «Monster of the Day» і «Popular Monsters» рендерить React
│   ├── bestiary-live.html  бестіарій повністю на React
│   ├── src/api/         fetch-запити, таймаут, помилки; Geolocation API
│   ├── src/store/       Redux: catalogSlice, monstersSlice, realmSlice
│   ├── src/components/  React-компоненти
│   └── package.json
├── static/              ЛР2–3: сайт на чистому HTML/CSS/JS (без фреймворків)
│   ├── index.html       Home — головна
│   ├── bestiary.html    Bestiary — каталог з фільтрами
│   ├── monster.html     Monster page — статблок Adult Red Dragon + кидки кубиків
│   ├── login.html       Log in — вхід (ЛР3)
│   ├── signup.html      Sign up — реєстрація
│   ├── css/style.css    єдиний файл стилів
│   ├── js/              скрипти ЛР3: theme.js, auth.js, dice.js
│   ├── images/          графіка сайту (WebP)
│   └── fonts/           шрифти (завантажити окремо, див. нижче)
└── README.md
```

Пізніше з'явиться `server/` (ЛР5–6).

## Як запустити

**Статичний сайт (ЛР2–3):** відкрий `static/index.html` у браузері або запусти розширення **Live Server** у VS Code.

**React-бестіарій (ЛР4):** потрібен [Node.js](https://nodejs.org) (LTS).

```
cd app
npm install        # лише перший раз: завантажує React, Redux, Vite у app/node_modules
npm run dev        # запускає сервер і відкриває http://localhost:5173/
```

Сервер Vite роздає й увесь статичний сайт із `static/` (стилі, картинки, тема, вхід, сторінка монстра). Адреси `/`, `/index.html` і `/bestiary.html` він підміняє React-версіями (`home.html`, `bestiary-live.html`; маленький плагін у `vite.config.js`), тому всі посилання сайту ведуть на живі сторінки, а старі HTML-файли ЛР2–3 лишаються без змін і так само відкриваються як звичайні файли. Зупинити сервер — `Ctrl + C`. Зібрати готову версію — `npm run build` (з'явиться папка `app/dist/`, перегляд — `npm run preview`).

### Шрифти

Файли шрифтів не входять до архіву — їх треба завантажити з Google Fonts:

1. [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond) → **Get font** → **Download all**. З папки `static/` в архіві скопіюй `CormorantGaramond-SemiBold.ttf` і `CormorantGaramond-Bold.ttf`.
2. [EB Garamond](https://fonts.google.com/specimen/EB+Garamond) → так само. Скопіюй `EBGaramond-Regular.ttf` і `EBGaramond-Italic.ttf`.
3. Поклади всі чотири файли в `static/fonts/`.

Без шрифтів сайт теж працює — браузер підставить Georgia.

## ЛР2 — де виконано вимоги

| Вимога | Де |
| --- | --- |
| 3–4 сторінки, семантична розмітка | 4 сторінки; `header`, `nav`, `main`, `section`, `article`, `figure`, `footer` |
| Навігація гіперпосиланнями | меню в шапці, хлібні крихти на сторінці монстра, картки |
| Таблиця `<table>` | `monster.html` — характеристики STR…CHA |
| Форма `<form>` | пошук (`index`), фільтри (`bestiary`), коментар (`monster`), реєстрація (`signup`) |
| ≥ 3 типи полів вводу | search, text, email, password, number, radio, checkbox, `select`, `textarea` |
| ≥ 2 різні списки | нумерований `ol` (Popular Monsters, хлібні крихти), маркований `ul` (Legendary Actions, картки) |
| ≥ 3 плаваючі елементи з різним позиціонуванням | `sticky` шапка і фільтри, `fixed` кнопка «нагору», `absolute` бейдж CR і номер у рейтингу, `float: right` ілюстрація, `float: left` буквиця |
| ≥ 5 зображень, одне з картою посилань | банер (день і ніч), емблема, дракон, заглушки; карта посилань — ілюстрація на `monster.html` (голова → Bite, крила → Wing Attack, хвіст → Tail) |
| Зовнішній CSS | `static/css/style.css`, підключений до всіх сторінок |
| Селектори класу, id, псевдоелемента, псевдокласу | у файлі позначені тегами `[CLASS]` `[ID]` `[P-EL]` `[P-CL]` |
| Комбінатор | `>`, `+`, `~`, нащадковий — тег `[COMB]` |
| Селектор з атрибутом | `[aria-current="page"]`, `[aria-disabled="true"]`, `input[type="search"]`, `a[rel="external"]` — тег `[ATTR]` |

Бонуси:

- **ARIA / доступність:** `aria-label`, `aria-current`, `aria-describedby`, `aria-hidden`, посилання «Skip to content», видимий фокус, контраст за WCAG 2.1, `prefers-reduced-motion`.
- **Адаптивність:** медіа-запити на 900, 560 і 385 px; сітки карток і шапка перебудовуються.
- **Графіка й анімація на CSS:** орнамент біля заголовків, буквиця, медальйони рейтингу, підйом карток, спалах атаки після кліку по карті.
- **Flexbox і grid:** шапка, пошук, сітки карток, каталог, «Monster of the Day».
- **Нічна тема без JavaScript:** перемикач у шапці (`:has()` + `:checked`) і автоматично за налаштуванням системи (`prefers-color-scheme`).
- **Друк:** `@media print` для збереження статблоку в PDF.

## ЛР3 — де виконано вимоги

Тестовий акаунт для входу: **artem** / **dragon123** (другий — dm_olena / owlbear42). Акаунти записані прямо в `js/auth.js`, сервера ще немає.

| Вимога | Де |
| --- | --- |
| Сторінка з полями вводу й кнопками | `login.html`, `signup.html`, `monster.html` (кнопки кидків) |
| Зовнішній скрипт | `js/auth.js`, `js/dice.js`, `js/theme.js`, підключені з `defer` |
| Приймає й обробляє дані | вхід: логін і пароль порівнюються з `DEMO_USERS` у `auth.js`; реєстрація: формат логіна, «логін уже зайнятий», e-mail, довжина пароля, збіг паролів |
| Змінює сторінку без перезавантаження | повідомлення під полями й під формою, ім'я користувача в шапці після входу, результат кидка й журнал кидків |
| ≥ 2 різні події | `submit` (перевірка форми), `blur` (формат логіна, e-mail, пароль), `input` (живе порівняння паролів), `click` (кидки), `change` (режим кидка, тема) |

**Бонус: різні дії на ту саму подію лише через систему подій** (`js/dice.js`). Кнопки *Attack* на сторінці монстра кидають d20 трьома способами: Normal, Advantage (два кубики, більший) або Disadvantage (два кубики, менший). Яку функцію виконає клік, вирішує не `if`, а подія `change` перемикача: вона знімає зі всіх кнопок старий обробник (`removeEventListener`) і вішає новий (`addEventListener`).

Ще в ЛР3: стан нічної теми зберігається в `localStorage` (`js/theme.js`) і більше не скидається при переході між сторінками.

## ЛР4 — де виконано вимоги

Тему погоджено з викладачем: замість погоди — каталог монстрів із відкритого [D&D 5e API](https://www.dnd5eapi.co) (JSON, без ключа).

| Вимога | Де |
| --- | --- |
| React-сторінка і набір компонент | бестіарій `app/bestiary-live.html` і головна `app/home.html`; `src/components/`: `Filters`, `Results`, `MonsterList`, `MonsterCard`, `MonsterDialog`, `StatBlock`, `RealmPanel`, `MonsterOfTheDay`, `PopularMonsters`, `ErrorBox`, `ProgressBar`, `StreamStats` |
| AJAX-запит на зовнішній сервер | `src/api/dndApi.js`: `fetch` до `https://www.dnd5eapi.co/api/2014/monsters` (список) і `/monsters/{index}` (статблок), відповідь у JSON |
| Блокування UI від кількох одночасних запитів | поки завантажується список, селекти CR, «Reset» і кнопки тестів вимкнені (`disabled`); замість карток — сірі заготовки (skeleton); вгорі — золотий прогрес-бар; `condition` у `createAsyncThunk` не пускає другий запит, поки йде перший; кнопки геолокації теж вимикаються |
| Обробка помилок комунікації | `getJson()`: таймаут 8 с (`AbortController`), немає з'єднання / сервер не знайдено, HTTP 404 / 429 / 5xx, невалідний JSON, неповні дані. Кожна помилка має зрозумілий текст і кнопку «Try again» (`ErrorBox`). Панель **Test error handling** у фільтрах навмисно надсилає зламані запити: 404, таймаут, неіснуючий сервер |

Бонуси:

- **Запити залежно від дій користувача.** Пошук на головній відкриває бестіарій з уже введеною назвою (`?q=`). Зміна діапазону CR одразу надсилає новий запит `?challenge_rating=5,6,7,…`; пошук за назвою працює з невеликою затримкою (debounce 300 мс); вибір регіону вручну теж робить запити.
- **Стрімінг даних при скролі.** Список показує по 12 карток і додає наступні, коли користувач докручує до кінця (`IntersectionObserver`). Кожна картка сама завантажує дані монстра, коли наближається до екрана (400 px), і **вивантажує** їх зі сховища, коли віддаляється (1600 px). Лічильники над списком показують, скільки монстрів зараз у пам'яті, скільки завантажено і скільки вивантажено.
- **Geolocation API.** Блок **Monsters of your realm**: кнопка «Find my realm» питає координати (`navigator.geolocation.getCurrentPosition`), за широтою визначає «регіон» (арктичний ≥ 60°, помірний ≥ 35°, пустельний ≥ 23.5°, тропічний) і завантажує 4 випадкових монстрів цього регіону паралельно (`Promise.allSettled`). Відмова в доступі, таймаут і відсутність геолокації обробляються; регіон можна обрати й вручну. Таблиця «регіон → монстри» складена вручну (`src/data/realms.js`), бо в API немає даних про ареали.
- **Redux і складні компоненти.** Redux Toolkit: `configureStore`, три слайси (`createSlice`) і асинхронні дії `createAsyncThunk` зі станами `pending / fulfilled / rejected`; власні хуки `useInView` і `useDebouncedValue`; модальне вікно на `<dialog>`.

## Теги версій

Кожна завершена лабораторна позначається тегом: `lab1`, `lab2`, …

```
git tag lab3
git push --tags
```
