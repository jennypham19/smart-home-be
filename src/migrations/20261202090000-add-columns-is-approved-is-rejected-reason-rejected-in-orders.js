'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('Orders');

    if (!tableDescription.is_approved) {
      await queryInterface.addColumn('Orders', 'is_approved', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false
      });
    }

    if (!tableDescription.is_rejected) {
      await queryInterface.addColumn('Orders', 'is_rejected', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false
      });
    }

    if (!tableDescription.reason_rejected) {
      await queryInterface.addColumn('Orders', 'reason_rejected', {
        type: Sequelize.TEXT,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('Orders', 'is_approved');
    await queryInterface.removeColumn('Orders', 'is_rejected');
    await queryInterface.removeColumn('Orders', 'reason_rejected');
  }
};
