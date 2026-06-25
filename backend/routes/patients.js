// backend/routes/patients.js
const express = require('express');
const router = express.Router();
const Patient = require('../models/Patient');
const minHeap = require('../services/minHeap');
const { analyzeSymptoms } = require('../services/aiService');
const { Mutex } = require('async-mutex');
const hospitalEvents = require('../services/notificationService');

// Mutex for queue synchronization
const queueMutex = new Mutex();

let tokenCounter = 1;

router.post('/register', async (req, res) => {
  try {
    const { name, age, symptoms } = req.body;
    if (!name || !age || !symptoms) {
      return res.status(400).json({ error: 'Name, age, symptoms required' });
    }

    // AI analysis outside mutex
    const aiResult = await analyzeSymptoms(name, age, symptoms);

    // Acquire mutex lock before touching queue
    const release = await queueMutex.acquire();
    console.log('🔒 Queue lock acquired');

    try {
      const patient = new Patient({
        name,
        age,
        symptoms,
        priority: aiResult.priority,
        priorityLabel: aiResult.priorityLabel,
        department: aiResult.department,
        waitTime: aiResult.waitTime,
        tokenNumber: tokenCounter++,
        status: 'Waiting'
      });

      await patient.save();

      // Safe heap insert
      minHeap.insert({
        id: patient._id.toString(),
        name: patient.name,
        priority: patient.priority,
        priorityLabel: patient.priorityLabel,
        department: patient.department,
        waitTime: patient.waitTime,
        tokenNumber: patient.tokenNumber
      });

      const queuePosition = minHeap.getAll()
        .findIndex(p => p.id === patient._id.toString()) + 1;

      // Emit patient registered event
      hospitalEvents.emit('patient:registered', {
        name: patient.name,
        priorityLabel: aiResult.priorityLabel,
        department: aiResult.department,
        tokenNumber: patient.tokenNumber,
        waitTime: aiResult.waitTime
      });

      // Emit emergency event if priority 1
      if (patient.priority === 1) {
        hospitalEvents.emit('patient:emergency', {
          name: patient.name,
          tokenNumber: patient.tokenNumber,
          reason: aiResult.reason
        });
      }

      // Emit queue updated event
      const allQueue = minHeap.getAll();
      hospitalEvents.emit('queue:updated', {
        total: allQueue.length,
        emergency: allQueue.filter(p => p.priority === 1).length
      });

      res.json({
        success: true,
        patient,
        aiAnalysis: aiResult,
        queuePosition
      });

    } finally {
      release();
      console.log('🔓 Queue lock released');
    }

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed: ' + err.message });
  }
});

router.get('/all', async (req, res) => {
  try {
    const patients = await Patient.find({ status: 'Waiting' })
      .sort({ priority: 1, registeredAt: 1 });
    res.json(patients);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/done/:id', async (req, res) => {
  try {
    await Patient.findByIdAndUpdate(req.params.id, { status: 'Done' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;