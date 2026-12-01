'use strict'
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class ProductMedia extends Model {
        static associate(models) {
            ProductMedia.belongsTo(models.Product, {
                foreignKey: 'product_id',
                as: 'Product'
            });
            ProductMedia.belongsTo(models.Media, {
                foreignKey: 'media_id',
                as: 'Media'
            });
        }
    }

    ProductMedia.init({
        id: {
            type: DataTypes.UUID,
            allowNull: false,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        product_id: {
            type: DataTypes.UUID,
            allowNull: false
        },
        media_id: {
            type: DataTypes.UUID,
            allowNull: false
        },
        is_thumbnail: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false
        },
        display_order: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0
        }
    }, {
        sequelize,
        modelName: 'ProductMedia',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
    });
    return ProductMedia;
}
