const express = require('express');
const router = express.Router();
const { sendError } = require('dorothy-dna-services').util;

const entity = require('./index');

const handle = (action, status = 200) => async (req, res) => {
  try {
    const result = await action(res.locals.user, req);

    if (status === 204) res.status(204).end();
    else res.status(status).json(result);
  } catch (ex) {
    if (ex.status) res.status(ex.status).json({ error: ex.message });
    else sendError(res, ex, 500);
  }
};

router.get('/', handle((user, req) => entity.list(user, req.query.community)));
router.post('/', handle((user, req) => entity.create(user, req.body), 201));
router.get('/:id/siblings', handle((user, req) => entity.siblings(user, req.params.id)));
router.post('/:id/proposal', handle((user, req) => entity.propose(user, req.params.id, req.body)));
router.post('/:id/merge', handle((user, req) => entity.merge(user, req.params.id, req.body), 201));
router.post('/:id/segment', handle((user, req) => entity.segment(user, req.params.id, req.body), 201));
router.post('/:id/close', handle((user, req) => entity.close(user, req.params.id)));
router.post('/:id/reopen', handle((user, req) => entity.reopen(user, req.params.id)));
router.get('/:id', handle((user, req) => entity.get(user, req.params.id)));
router.put('/:id', handle((user, req) => entity.update(user, req.params.id, req.body)));
router.delete('/:id', handle((user, req) => entity.remove(user, req.params.id), 204));

module.exports = router;
