'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('ArchiveOrders');

    if (!tableDescription.note) {
      await queryInterface.addColumn('ArchiveOrders', 'note', {
        type: Sequelize.TEXT,
        allowNull: true
      });
    }
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('ArchiveOrders', 'note');
  }
};
