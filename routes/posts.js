import express from 'express';
import { query } from '../db/index.js';

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/signin');
  next();
}

// List all posts
router.get('/', async (req, res) => {
  const result = await query(
    `SELECT b.blog_id, b.title, b.body, b.date_created, b.creator_user_id, u.name as creator_name
     FROM blogs b
     JOIN users u ON u.user_id = b.creator_user_id
     ORDER BY b.date_created DESC`
  );
  res.render('index', { title: 'Blog Feed', posts: result.rows });
});

// New post form
router.get('/new', requireAuth, (req, res) => {
  res.render('new', { title: 'New Post', error: null, values: {} });
});

// Create post
router.post('/', requireAuth, async (req, res) => {
  const { title, body } = req.body;
  const user = req.session.user;
  try {
    await query(
      `INSERT INTO blogs (creator_name, creator_user_id, title, body, date_created)
       VALUES ($1,$2,$3,$4, NOW())`,
      [user.name, user.user_id, title, body]
    );
    res.redirect('/posts');
  } catch (err) {
    console.error(err);
    res.status(500).render('new', { title: 'New Post', error: 'Failed to create post.', values: { title, body } });
  }
});

// Edit form
router.get('/:id/edit', requireAuth, async (req, res) => {
  const id = req.params.id;
  const result = await query('SELECT * FROM blogs WHERE blog_id=$1', [id]);
  if (result.rowCount === 0) return res.sendStatus(404);
  const post = result.rows[0];
  if (post.creator_user_id !== req.session.user.user_id) {
    return res.status(403).send('Forbidden: you can only edit your own posts.');
  }
  res.render('edit', { title: 'Edit Post', error: null, post });
});

// Update post
router.put('/:id', requireAuth, async (req, res) => {
  const id = req.params.id;
  const { title, body } = req.body;
  const userId = req.session.user.user_id;
  try {
    const { rowCount } = await query(
      `UPDATE blogs
       SET title=$1, body=$2
       WHERE blog_id=$3 AND creator_user_id=$4`,
      [title, body, id, userId]
    );
    if (rowCount === 0) return res.status(403).send('Forbidden or not found.');
    res.redirect('/posts');
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error.');
  }
});

// Delete post
router.delete('/:id', requireAuth, async (req, res) => {
  const id = req.params.id;
  const userId = req.session.user.user_id;
  try {
    const { rowCount } = await query(
      `DELETE FROM blogs WHERE blog_id=$1 AND creator_user_id=$2`,
      [id, userId]
    );
    if (rowCount === 0) return res.status(403).send('Forbidden or not found.');
    res.redirect('/posts');
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error.');
  }
});
 
// JSON version of requireAuth: returns 401 instead of redirect
function requireAuthApi(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  next();
}

// ----- API: LIST ALL POSTS -----
router.get('/api/posts', async (req, res) => {
  try {
    const result = await query(
      `SELECT b.blog_id, b.title, b.body, b.date_created, b.creator_user_id, b.creator_name
       FROM blogs b
       ORDER BY b.date_created DESC`
    );
    res.json({ success: true, posts: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ----- API: SINGLE POST -----
router.get('/api/posts/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const result = await query(
      `SELECT b.blog_id, b.title, b.body, b.date_created, b.creator_user_id, b.creator_name
       FROM blogs b
       WHERE b.blog_id=$1`,
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Not found' });
    }
    res.json({ success: true, post: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ----- API: CREATE POST -----
router.post('/api/posts', requireAuthApi, async (req, res) => {
  const { title, body } = req.body;
  const user = req.session.user;

  try {
    const insert = await query(
      `INSERT INTO blogs (creator_name, creator_user_id, title, body, date_created)
       VALUES ($1,$2,$3,$4, NOW())
       RETURNING blog_id, title, body, date_created, creator_user_id, creator_name`,
      [user.name, user.user_id, title, body]
    );
    res.status(201).json({ success: true, post: insert.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to create post.' });
  }
});

// ----- API: UPDATE POST -----
router.put('/api/posts/:id', requireAuthApi, async (req, res) => {
  const id = req.params.id;
  const { title, body } = req.body;
  const userId = req.session.user.user_id;

  try {
    const updated = await query(
      `UPDATE blogs
       SET title=$1, body=$2
       WHERE blog_id=$3 AND creator_user_id=$4
       RETURNING blog_id, title, body, date_created, creator_user_id, creator_name`,
      [title, body, id, userId]
    );

    if (updated.rowCount === 0) {
      return res
        .status(403)
        .json({ success: false, message: 'Forbidden or not found.' });
    }

    res.json({ success: true, post: updated.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ----- API: DELETE POST -----
router.delete('/api/posts/:id', requireAuthApi, async (req, res) => {
  const id = req.params.id;
  const userId = req.session.user.user_id;

  try {
    const { rowCount } = await query(
      `DELETE FROM blogs WHERE blog_id=$1 AND creator_user_id=$2`,
      [id, userId]
    );
    if (rowCount === 0) {
      return res
        .status(403)
        .json({ success: false, message: 'Forbidden or not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

export default router;