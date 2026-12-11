'use strict'
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class ArchiveOrder extends Model {
        static associate(models) {
            ArchiveOrder.belongsTo(models.Order, {
                foreignKey: 'order_id',
                as: 'ArchivedOrder'
            });
            ArchiveOrder.belongsTo(models.DeliveryOrder, {
                foreignKey: 'delivery_order_id',
                as: 'ArchivedDeliveryOrder'
            });
            ArchiveOrder.belongsTo(models.User, {
                foreignKey: 'archived_by',
                as: 'ArchivedByUser'
            });
        }
    }

    ArchiveOrder.init({
        id: {
            type: DataTypes.UUID,
            allowNull: false,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        order_id: {
            type: DataTypes.UUID,
            allowNull: true
        },
        delivery_order_id: {
            type: DataTypes.UUID,
            allowNull: true
        },
        archived_date: {
            type: DataTypes.DATE,
            allowNull: true
        },
        archived_by: {
            type: DataTypes.UUID,
            allowNull: true
        },
        archived_reason: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        note: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        // Loại đơn được lưu trữ: đơn sản xuất / đơn giao nhận
        type: {
            type: DataTypes.ENUM('production_order', 'exchange_order'),
            allowNull: true
        },
        status: {
            type: DataTypes.ENUM('archived', 'unarchived'),
            defaultValue: 'archived'
        }
    }, {
        sequelize,
        modelName: 'ArchiveOrder',
        // Timestamps + soft delete (deleted_at)
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        deletedAt: 'deleted_at',
        paranoid: true,
    });
    return ArchiveOrder;
}
