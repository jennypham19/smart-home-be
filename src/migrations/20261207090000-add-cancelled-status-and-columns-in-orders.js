'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    // Postgres: thêm giá trị 'cancelled' vào kiểu ENUM của cột status.
    // ALTER TYPE ... ADD VALUE không chạy được trong transaction nên gọi trực tiếp.
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_Orders_status" ADD VALUE IF NOT EXISTS 'cancelled';`
    );

    const tableDescription = await queryInterface.describeTable('Orders');

    if (!tableDescription.cancelled_reason) {
      await queryInterface.addColumn('Orders', 'cancelled_reason', {
        type: Sequelize.TEXT,
        allowNull: true
      });
    }

    if (!tableDescription.rejected_date) {
      await queryInterface.addColumn('Orders', 'rejected_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('Orders', 'cancelled_reason');
    await queryInterface.removeColumn('Orders', 'rejected_date');
    // Lưu ý: Postgres không hỗ trợ xoá 1 value khỏi ENUM, nên không rollback 'cancelled'.
  }
};
