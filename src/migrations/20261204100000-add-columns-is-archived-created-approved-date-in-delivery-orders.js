'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('DeliveryOrders');

    if (!tableDescription.is_archived) {
      await queryInterface.addColumn('DeliveryOrders', 'is_archived', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false
      });
    }

    if (!tableDescription.created_date) {
      await queryInterface.addColumn('DeliveryOrders', 'created_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }

    if (!tableDescription.approved_date) {
      await queryInterface.addColumn('DeliveryOrders', 'approved_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('DeliveryOrders', 'is_archived');
    await queryInterface.removeColumn('DeliveryOrders', 'created_date');
    await queryInterface.removeColumn('DeliveryOrders', 'approved_date');
  }
};
