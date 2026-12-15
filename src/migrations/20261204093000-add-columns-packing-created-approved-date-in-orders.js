'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('Orders');

    if (!tableDescription.packing_date) {
      await queryInterface.addColumn('Orders', 'packing_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }

    if (!tableDescription.created_date) {
      await queryInterface.addColumn('Orders', 'created_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }

    if (!tableDescription.approved_date) {
      await queryInterface.addColumn('Orders', 'approved_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('Orders', 'packing_date');
    await queryInterface.removeColumn('Orders', 'created_date');
    await queryInterface.removeColumn('Orders', 'approved_date');
  }
};
