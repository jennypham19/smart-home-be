'use strict'
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
    class Category extends Model {
        static associate(models) {
            // Danh mục cha - con (tự tham chiếu)
            Category.belongsTo(models.Category, {
                foreignKey: 'parent_id',
                as: 'ParentCategory'
            });
            Category.hasMany(models.Category, {
                foreignKey: 'parent_id',
                as: 'ChildCategories'
            });
        }
    }

    Category.init({
        id: {
            type: DataTypes.UUID,
            allowNull: false,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        parent_id: {
            type: DataTypes.UUID,
            allowNull: true
        },
        color: {
            type: DataTypes.STRING,
            allowNull: true
        },
        icon: {
            type: DataTypes.STRING,
            allowNull: true
        },
        is_active: {
            type: DataTypes.BOOLEAN,
            defaultValue: true
        }
    }, {
        sequelize,
        modelName: 'Category',
        // Timestamps + soft delete (deleted_at)
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        deletedAt: 'deleted_at',
        paranoid: true,
    });
    return Category;
}
