'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('DeliveryOrders');

    if (!tableDescription.cancelled_reason) {
      await queryInterface.addColumn('DeliveryOrders', 'cancelled_reason', {
        type: Sequelize.TEXT,
        allowNull: true
      });
    }

    if (!tableDescription.rejected_date) {
      await queryInterface.addColumn('DeliveryOrders', 'rejected_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('DeliveryOrders', 'cancelled_reason');
    await queryInterface.removeColumn('DeliveryOrders', 'rejected_date');
  }
};
