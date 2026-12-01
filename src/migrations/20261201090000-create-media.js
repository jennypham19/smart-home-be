'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('Media', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
        primaryKey: true,
        allowNull: false
      },
      file_name: {
        type: Sequelize.STRING,
        allowNull: false
      },
      file_url: {
        type: Sequelize.TEXT,
        allowNull: false
      },
      public_id: {
        type: Sequelize.STRING,
        allowNull: true
      },
      file_type: {
        type: Sequelize.ENUM('image', 'video', 'document'),
        allowNull: false
      },
      mime_type: {
        type: Sequelize.STRING,
        allowNull: true
      },
      file_size: {
        type: Sequelize.BIGINT,
        allowNull: true
      },
      storage_provider: {
        // cloudinary, r2
        type: Sequelize.STRING,
        allowNull: true
      },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE, allowNull: true }
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.dropTable('Media');
    // Postgres: xoá luôn kiểu ENUM do Sequelize sinh ra để migrate lại không lỗi "type already exists"
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Media_file_type";');
  }
};
