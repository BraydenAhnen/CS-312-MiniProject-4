import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import methodOverride from 'method-override';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { fileURLToPath } from 'url';
import { pool } from './db/index.js';
import authRouter from './routes/auth.js';
import postsRouter from './routes/posts.js';
import cors from 'cors';  
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static and parsing
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(express.json());
app.use(
  cors({
    origin: 'http://localhost:3000', // adjust as needed
    credentials: true
  })  
)


// Sessions
const PgSession = connectPgSimple(session);
app.use(
  session({
    store: new PgSession({
      pool,                // use existing pg Pool
      tableName: 'session' // will auto-create if not exists
    }),
    secret: process.env.SESSION_SECRET || 'dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
      sameSite: 'lax'
    }
  })
);

// Locals helper for views
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  next();
});

// Routes
app.use('/', authRouter);
app.use('/posts', postsRouter);

// Home redirect
app.get('/', async (req, res) => {
  res.redirect('/posts');
});

// 404
app.use((req, res) => {
  res.status(404).render('404', { title: 'Not Found' });
});

const PORT = 4000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});