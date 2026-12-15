'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    // 1. Đổi order_id: allowNull false -> true
    await queryInterface.changeColumn('ArchiveOrders', 'order_id', {
      type: Sequelize.UUID,
      allowNull: true
    });

    // 2. Thêm cột delivery_order_id (FK -> DeliveryOrders)
    const tableDescription = await queryInterface.describeTable('ArchiveOrders');
    if (!tableDescription.delivery_order_id) {
      await queryInterface.addColumn('ArchiveOrders', 'delivery_order_id', {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'DeliveryOrders', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('ArchiveOrders', 'delivery_order_id');

    // Khôi phục order_id về allowNull false
    await queryInterface.changeColumn('ArchiveOrders', 'order_id', {
      type: Sequelize.UUID,
      allowNull: false
    });
  }
};
