'use strict'
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class Media extends Model {
        static associate(models) {
            Media.hasMany(models.ProductMedia, {
                foreignKey: 'media_id',
                as: 'ProductMediaOfMedia'
            });
        }
    }

    Media.init({
        id: {
            type: DataTypes.UUID,
            allowNull: false,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        file_name: {
            type: DataTypes.STRING,
            allowNull: false
        },
        file_url: {
            type: DataTypes.TEXT,
            allowNull: false
        },
        public_id: {
            type: DataTypes.STRING,
            allowNull: true
        },
        file_type: {
            type: DataTypes.ENUM('image', 'video', 'document'),
            allowNull: false
        },
        mime_type: {
            type: DataTypes.STRING,
            allowNull: true
        },
        file_size: {
            type: DataTypes.BIGINT,
            allowNull: true
        },
        storage_provider: {
            // cloudinary, r2
            type: DataTypes.STRING,
            allowNull: true
        }
    }, {
        sequelize,
        modelName: 'Media',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        deletedAt: 'deleted_at',
        paranoid: true,
    });
    return Media;
}
