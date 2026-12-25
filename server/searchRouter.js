import express from 'express';

import { ApiError } from './organizationsStore.js';
import { resolveRequestActorId } from './requestAuth.js';

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: null });
}

function handleError(res, err) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      status: 'error',
      message: err.message,
      errors: err.errors || undefined,
    });
  }
  console.error('Search API error:', err);
  return res.status(500).json({
    status: 'error',
    message: err?.message || 'Unexpected search error.',
  });
}

export function createSearchRouter(searchStore) {
  const router = express.Router();

  router.get(['/', ''], (req, res) => {
    try {
      res.json(searchStore.globalSearch(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/suggestions', (req, res) => {
    try {
      res.json(searchStore.getSuggestions(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/all', (req, res) => {
    try {
      res.json(searchStore.globalSearch(req.query, getActorId(req), { perCategory: 20 }));
    } catch (err) {
      handleError(res, err);
    }
  });

  for (const cat of ['projects', 'tasks', 'teams', 'employees', 'messages', 'meetings', 'files']) {
    router.get(`/${cat}`, (req, res) => {
      try {
        res.json(searchStore.searchCategory(cat, req.query, getActorId(req)));
      } catch (err) {
        handleError(res, err);
      }
    });
  }

  for (const cat of ['tasks', 'projects', 'teams', 'employees']) {
    router.get(`/advanced/${cat}`, (req, res) => {
      try {
        res.json(searchStore.searchCategory(cat, req.query, getActorId(req)));
      } catch (err) {
        handleError(res, err);
      }
    });
  }

  router.get('/saved', (req, res) => {
    try {
      res.json(searchStore.listSavedSearches(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/saved', (req, res) => {
    try {
      const created = searchStore.createSavedSearch(req.body || {}, getActorId(req));
      res.status(201).json(created);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/saved/:id', (req, res) => {
    try {
      res.json(searchStore.getSavedSearch(req.params.id, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/saved/:id', (req, res) => {
    try {
      res.json(searchStore.updateSavedSearch(req.params.id, req.body || {}, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/saved/:id', (req, res) => {
    try {
      searchStore.deleteSavedSearch(req.params.id, getActorId(req));
      res.status(204).end();
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/saved/:id/run', (req, res) => {
    try {
      res.json(searchStore.runSavedSearch(req.params.id, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/history', (req, res) => {
    try {
      res.json(searchStore.listHistory(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/history/:id', (req, res) => {
    try {
      searchStore.deleteHistoryItem(req.params.id, getActorId(req));
      res.status(204).end();
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/history/clear', (req, res) => {
    try {
      res.json(searchStore.clearHistory(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}
