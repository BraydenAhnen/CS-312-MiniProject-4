import express from 'express';
import bcrypt from 'bcrypt';
import { query } from '../db/index.js';

const router = express.Router();

function requireGuest(req, res, next) {
  if (req.session.user) return res.redirect('/posts');
  next();
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/signin');
  next();
}

router.get('/signup', requireGuest, (req, res) => {
  res.render('signup', { title: 'Sign Up', error: null, values: {} });
});

router.post('/signup', requireGuest, async (req, res) => {
  const { user_id, password, name } = req.body;
  try {
    const exists = await query('SELECT 1 FROM users WHERE user_id=$1', [user_id]);
    if (exists.rowCount > 0) {
      return res.status(400).render('signup', { title: 'Sign Up', error: 'User ID already taken.', values: { user_id, name } });
    }
    const hash = await bcrypt.hash(password, 10);
    await query('INSERT INTO users(user_id, password, name) VALUES ($1,$2,$3)', [user_id, hash, name]);
    res.redirect('/signin');
  } catch (err) {
    console.error(err);
    res.status(500).render('signup', { title: 'Sign Up', error: 'Server error. Try again.', values: { user_id, name } });
  }
});

router.get('/signin', requireGuest, (req, res) => {
  res.render('signin', { title: 'Sign In', error: null, values: {} });
});

router.post('/signin', requireGuest, async (req, res) => {
  const { user_id, password } = req.body;
  try {
    const result = await query('SELECT user_id, password, name FROM users WHERE user_id=$1', [user_id]);
    if (result.rowCount === 0) {
      return res.status(400).render('signin', { title: 'Sign In', error: 'Invalid credentials.', values: { user_id } });
    }
    const user = result.rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(400).render('signin', { title: 'Sign In', error: 'Invalid credentials.', values: { user_id } });
    }
    req.session.user = { user_id: user.user_id, name: user.name };
    res.redirect('/posts');
  } catch (err) {
    console.error(err);
    res.status(500).render('signin', { title: 'Sign In', error: 'Server error. Try again.', values: { user_id } });
  }
});

router.post('/signout', requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.redirect('/signin');
  });
});

// if not logged in, return 401 instead of redirect
function requireAuthApi(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  next();
}

// ----- API: SIGNUP -----
router.post('/api/signup', async (req, res) => {
  const { user_id, password, name } = req.body;
  try {
    const exists = await query('SELECT 1 FROM users WHERE user_id=$1', [user_id]);
    if (exists.rowCount > 0) {
      return res
        .status(400)
        .json({ success: false, message: 'User ID already taken.' });
    }

    const hash = await bcrypt.hash(password, 10);
    await query(
      'INSERT INTO users(user_id, password, name) VALUES ($1,$2,$3)',
      [user_id, hash, name]
    );

    return res.json({ success: true, message: 'Signup successful.' });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ success: false, message: 'Server error. Try again.' });
  }
});

// ----- API: SIGNIN -----
router.post('/api/signin', async (req, res) => {
  const { user_id, password } = req.body;
  try {
    const result = await query(
      'SELECT user_id, password, name FROM users WHERE user_id=$1',
      [user_id]
    );
    if (result.rowCount === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid credentials.' });
    }
    const user = result.rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid credentials.' });
    }

    // store in session 
    req.session.user = { user_id: user.user_id, name: user.name };
    return res.json({
      success: true,
      message: 'Signin successful.',
      user: { user_id: user.user_id, name: user.name }
    });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ success: false, message: 'Server error. Try again.' });
  }
});

// ----- API: SIGNOUT -----
router.post('/api/signout', requireAuthApi, (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true, message: 'Signed out.' });
  });
});



export default router;
