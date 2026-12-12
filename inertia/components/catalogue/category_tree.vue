<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import FacetSection from '~/components/catalogue/facet_section.vue'
import CategoryTreeItem from '~/components/catalogue/category_tree_item.vue'
import { buildCategoryTree, expandedCategoryId } from '#shared/helpers/catalogue_filter_bar'
import type { CategoryType } from '#shared/types/category'
import type { CategoryFacetCountsType } from '#shared/types/catalogue_filters'

/**
 * Filtre « Catégorie » : arbre catégorie > sous-catégorie. Choisir une catégorie
 * de premier niveau la déplie et retient aussi ses sous-catégories ; les
 * sous-catégories ne s'affichent que sous la catégorie dépliée. Avec des
 * compteurs, une catégorie sans produit pour les filtres en cours est masquée.
 */
const props = defineProps<{
  categories: CategoryType[]
  selectedId: number | null
  // Compteurs de l'arbre ; absents ou éteints = toutes les catégories, sans compteur.
  counts?: CategoryFacetCountsType
}>()

defineEmits<{ select: [categoryId: number | null] }>()

const { t } = useI18n()

const tree = computed(() =>
  buildCategoryTree({
    categories: props.categories,
    counts: props.counts,
    selectedId: props.selectedId,
  })
)

const expandedId = computed(() => expandedCategoryId(props.categories, props.selectedId))
</script>

<template>
  <FacetSection as="section" :title="t('products.index.category')">
    <ul class="flex flex-col gap-0.5" data-testid="category-tree">
      <li>
        <CategoryTreeItem
          :label="t('products.index.allCategories')"
          :selected="selectedId === null"
          @select="$emit('select', null)"
        />
      </li>
      <li v-for="branch in tree" :key="branch.id">
        <CategoryTreeItem
          :label="branch.label"
          :count="branch.count"
          :selected="selectedId === branch.id"
          @select="$emit('select', branch.id)"
        />
        <ul
          v-if="branch.id === expandedId && branch.children.length > 0"
          class="mt-0.5 ml-3 flex flex-col gap-0.5 border-l border-hairline pl-2"
          :aria-label="branch.label"
        >
          <li v-for="child in branch.children" :key="child.id">
            <CategoryTreeItem
              :label="child.label"
              :count="child.count"
              :selected="selectedId === child.id"
              @select="$emit('select', child.id)"
            />
          </li>
        </ul>
      </li>
    </ul>
  </FacetSection>
</template>
