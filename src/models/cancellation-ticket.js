'use strict'
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class CancellationTicket extends Model {
        static associate(models) {
            CancellationTicket.belongsTo(models.Order, {
                foreignKey: 'order_id',
                as: 'CancellationOrder'
            });
            CancellationTicket.belongsTo(models.User, {
                foreignKey: 'created_by',
                as: 'CancellationCreatedByUser'
            });
            CancellationTicket.belongsTo(models.User, {
                foreignKey: 'approved_by',
                as: 'CancellationApprovedByUser'
            });
        }
    }

    CancellationTicket.init({
        id: {
            type: DataTypes.UUID,
            allowNull: false,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        order_id: {
            type: DataTypes.UUID,
            allowNull: false
        },
        status: {
            type: DataTypes.ENUM('pending_approval', 'approved'),
            defaultValue: 'pending_approval'
        },
        created_by: {
            type: DataTypes.UUID,
            allowNull: true
        },
        approved_by: {
            type: DataTypes.UUID,
            allowNull: true
        },
        created_date: {
            type: DataTypes.DATE,
            allowNull: true
        },
        approved_date: {
            type: DataTypes.DATE,
            allowNull: true
        }
    }, {
        sequelize,
        modelName: 'CancellationTicket',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
    });
    return CancellationTicket;
}
