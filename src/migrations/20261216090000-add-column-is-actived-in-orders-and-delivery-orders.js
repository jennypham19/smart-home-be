'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const ordersDescription = await queryInterface.describeTable('Orders');
    if (!ordersDescription.is_actived) {
      await queryInterface.addColumn('Orders', 'is_actived', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      });
    }

    const deliveryOrdersDescription = await queryInterface.describeTable('DeliveryOrders');
    if (!deliveryOrdersDescription.is_actived) {
      await queryInterface.addColumn('DeliveryOrders', 'is_actived', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('Orders', 'is_actived');
    await queryInterface.removeColumn('DeliveryOrders', 'is_actived');
  }
};
