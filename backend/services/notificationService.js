// backend/services/notificationService.js
const EventEmitter = require('events');

class HospitalEventEmitter extends EventEmitter {}

const hospitalEvents = new HospitalEventEmitter();

// Event: New patient registered
hospitalEvents.on('patient:registered', (patient) => {
  console.log('📢 EVENT: New patient registered');
  console.log(`   → Name: ${patient.name}`);
  console.log(`   → Priority: ${patient.priorityLabel}`);
  console.log(`   → Department: ${patient.department}`);
  console.log(`   → Token: #${patient.tokenNumber}`);
  console.log(`   → Wait Time: ${patient.waitTime}`);
});

// Event: Patient called next
hospitalEvents.on('patient:called', (patient) => {
  console.log('🔔 EVENT: Patient called to counter');
  console.log(`   → Name: ${patient.name}`);
  console.log(`   → Token: #${patient.tokenNumber}`);
  console.log(`   → Department: ${patient.department}`);
});

// Event: Emergency patient detected
hospitalEvents.on('patient:emergency', (patient) => {
  console.log('🚨 EMERGENCY ALERT: Critical patient registered!');
  console.log(`   → Name: ${patient.name}`);
  console.log(`   → Token: #${patient.tokenNumber}`);
  console.log(`   → Reason: ${patient.reason}`);
});

// Event: Queue updated
hospitalEvents.on('queue:updated', (stats) => {
  console.log('📊 EVENT: Queue updated');
  console.log(`   → Total Waiting: ${stats.total}`);
  console.log(`   → Emergency: ${stats.emergency}`);
});

module.exports = hospitalEvents; 
