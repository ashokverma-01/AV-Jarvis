const { getDbStatus } = require('../config/db');

function getHealth(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'av-jarvis-backend',
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
}

module.exports = { getHealth };
