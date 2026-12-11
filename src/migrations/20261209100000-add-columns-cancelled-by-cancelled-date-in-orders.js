'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('Orders');

    if (!tableDescription.cancelled_by) {
      await queryInterface.addColumn('Orders', 'cancelled_by', {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'Users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      });
    }

    if (!tableDescription.cancelled_date) {
      await queryInterface.addColumn('Orders', 'cancelled_date', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('Orders', 'cancelled_by');
    await queryInterface.removeColumn('Orders', 'cancelled_date');
  }
};
