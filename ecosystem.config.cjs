module.exports = {
  apps: [{
    name: 'mobile-shop-crm',
    script: 'src/server.js',
    instances: 1,
    exec_mode: 'fork',
    env: { NODE_ENV: 'production' },
    max_memory_restart: '500M',
    time: true,
    kill_timeout: 10000,
    wait_ready: false,
    autorestart: true,
    max_restarts: 10,
    restart_delay: 5000
  }]
};