'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('ArchiveOrders');

    if (!tableDescription.type) {
      await queryInterface.addColumn('ArchiveOrders', 'type', {
        type: Sequelize.ENUM('production_order', 'exchange_order'),
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('ArchiveOrders', 'type');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_ArchiveOrders_type";');
  }
};
