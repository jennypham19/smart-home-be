'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('DeliveryOrders');

    if (!tableDescription.is_approved) {
      await queryInterface.addColumn('DeliveryOrders', 'is_approved', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false
      });
    }

    if (!tableDescription.is_rejected) {
      await queryInterface.addColumn('DeliveryOrders', 'is_rejected', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false
      });
    }

    if (!tableDescription.reason_rejected) {
      await queryInterface.addColumn('DeliveryOrders', 'reason_rejected', {
        type: Sequelize.TEXT,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('DeliveryOrders', 'is_approved');
    await queryInterface.removeColumn('DeliveryOrders', 'is_rejected');
    await queryInterface.removeColumn('DeliveryOrders', 'reason_rejected');
  }
};
