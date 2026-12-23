'use strict';
const { createApp } = require('./src/app');

const port = Number(process.env.PORT || 3210);
const { server } = createApp();
server.listen(port, () => {
  console.log(`Prototype demo đang chạy local: http://localhost:${port}`);
  console.log('Tài khoản demo: user_demo / demo-user-123 | admin_demo / demo-admin-123');
  console.log('Dữ liệu demo, provider mock, không dùng cho production.');
});
