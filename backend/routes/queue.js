// backend/routes/queue.js
const express = require('express');
const router = express.Router();
const minHeap = require('../services/minHeap');
const { redisClient } = require('../services/aiService');
const hospitalEvents = require('../services/notificationService');

const QUEUE_CACHE_KEY = 'queue:live';
const QUEUE_CACHE_TTL = 5; // 5 seconds

// Get live queue — Redis cached
router.get('/live', async (req, res) => {
  try {
    // Check Redis cache first
    const cached = await redisClient.get(QUEUE_CACHE_KEY);
    if (cached) {
      console.log('✅ Queue Cache HIT');
      return res.json(JSON.parse(cached));
    }

    console.log('❌ Queue Cache MISS — reading from heap');

    const queue = minHeap.getAll();
    const response = {
      queue,
      total: minHeap.size()
    };

    // Cache for 5 seconds
    await redisClient.setEx(QUEUE_CACHE_KEY, QUEUE_CACHE_TTL, JSON.stringify(response));

    res.json(response);

  } catch (err) {
    // Redis fail hone pe bhi heap se serve karo
    console.log('Redis error, serving from heap:', err.message);
    res.json({
      queue: minHeap.getAll(),
      total: minHeap.size()
    });
  }
});

// Call next patient
router.post('/next', async (req, res) => {
  try {
    const next = minHeap.extractMin();

    if (!next) {
      return res.json({ message: 'Queue empty' });
    }

    // Invalidate cache
    await redisClient.del(QUEUE_CACHE_KEY);
    console.log('🗑️ Queue cache invalidated');

    // Emit patient called event
    hospitalEvents.emit('patient:called', {
      name: next.name,
      tokenNumber: next.tokenNumber,
      department: next.department
    });

    // Emit queue updated event
    const allQueue = minHeap.getAll();
    hospitalEvents.emit('queue:updated', {
      total: allQueue.length,
      emergency: allQueue.filter(p => p.priority === 1).length
    });

    res.json({ calledPatient: next });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;