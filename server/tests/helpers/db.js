const mongoose = require('mongoose');
let mem;

// Uses TEST_MONGO_URI if you have a local MongoDB; otherwise downloads a throwaway in-memory one.
exports.connect = async () => {
  if (process.env.TEST_MONGO_URI) {
    await mongoose.connect(`${process.env.TEST_MONGO_URI}/test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`);
  } else {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mem = await MongoMemoryServer.create();
    await mongoose.connect(mem.getUri());
  }
};
exports.disconnect = async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mem) await mem.stop();
};
