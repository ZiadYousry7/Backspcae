import { Column, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, CreateDateColumn } from 'typeorm';
import { BaseEntityWithTimestamps } from './base';
import { Branch, RecordStatus } from './geo.entities';

@Entity('product_categories')
export class ProductCategory extends BaseEntityWithTimestamps {
  @Index({ unique: true }) @Column({ type: 'varchar', length: 30 }) code: string;
  @Column({ type: 'varchar', length: 120 }) nameAr: string;
  @Column({ type: 'varchar', length: 120, nullable: true }) nameEn: string | null;
  @Column({ type: 'uuid', nullable: true }) parentId: string | null;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE }) status: RecordStatus;
  @DeleteDateColumn({ type: 'timestamptz' }) deletedAt: Date | null;
}

@Entity('units')
export class Unit {
  @PrimaryColumn({ type: 'varchar', length: 15 }) code: string;
  @Column({ type: 'varchar', length: 50 }) nameAr: string;
  @Column({ type: 'varchar', length: 50 }) nameEn: string;
  @Column({ default: false }) allowsDecimal: boolean;
  @Column({ default: true }) active: boolean;
}

@Entity('products')
export class Product extends BaseEntityWithTimestamps {
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40 }) code: string;
  @Column({ type: 'varchar', length: 200 }) nameAr: string;
  @Column({ type: 'varchar', length: 200 }) nameEn: string;
  @Index() @Column('uuid') categoryId: string;
  @ManyToOne(() => ProductCategory) @JoinColumn({ name: 'category_id' }) category?: ProductCategory;
  @Column({ type: 'varchar', length: 100, nullable: true }) brand: string | null;
  @Column({ type: 'text', nullable: true }) imageUrl: string | null;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE }) status: RecordStatus;
  @DeleteDateColumn({ type: 'timestamptz' }) deletedAt: Date | null;
}

@Entity('skus')
@Index('uq_skus_barcode', ['barcode'], { unique: true, where: 'barcode IS NOT NULL' })
export class Sku extends BaseEntityWithTimestamps {
  @Index() @Column('uuid') productId: string;
  @ManyToOne(() => Product) @JoinColumn({ name: 'product_id' }) product?: Product;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40 }) skuCode: string;
  @Column({ type: 'varchar', length: 40, nullable: true }) barcode: string | null;
  @Column({ type: 'varchar', length: 15 }) unitCode: string;
  @ManyToOne(() => Unit) @JoinColumn({ name: 'unit_code' }) unit?: Unit;
  @Column({ type: 'numeric', precision: 12, scale: 3, nullable: true }) packSize: string | null;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE }) status: RecordStatus;
  @DeleteDateColumn({ type: 'timestamptz' }) deletedAt: Date | null;
}

/** Optional branch assortment. When a branch has rows here, only those SKUs are expected at the branch. */
@Entity('branch_assortments')
export class BranchAssortment {
  @PrimaryColumn('uuid') branchId: string;
  @PrimaryColumn('uuid') skuId: string;
  @ManyToOne(() => Branch, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'branch_id' }) branch?: Branch;
  @ManyToOne(() => Sku, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'sku_id' }) sku?: Sku;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
