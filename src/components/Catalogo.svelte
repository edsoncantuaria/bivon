<script lang="ts">
  import { api, ApiError, json, type Category, type Item, type Store } from "../lib/api";
  import { errorText, t, type Locale } from "../lib/i18n";
  import { formatMoney, parseMoneyToCents } from "../../shared/core";
  import Picker from "./Picker.svelte";
  import PhotoField from "./PhotoField.svelte";
  import Modal from "./Modal.svelte";
  import Switch from "./Switch.svelte";
  import Icon from "./Icon.svelte";

  let { locale, store, toast }: { locale: Locale; store: Store; toast: (msg: string) => void } = $props();

  let categories = $state<Category[]>([]);
  let items = $state<Item[]>([]);
  let error = $state("");
  let loading = $state(true);
  let catName = $state("");
  let editingCat = $state<Category | null>(null);
  let itemOpen = $state(false);
  let editingItem = $state<Item | null>(null);
  let itemName = $state("");
  let itemDesc = $state("");
  let itemPrice = $state("");
  let itemStock = $state("-1");
  let itemAvailable = $state(true);
  let itemCategory = $state("");
  let itemPhoto = $state<File | null>(null);
  let itemPhotoRemoved = $state(false);
  let confirmDelete = $state<{ kind: string; id: number; name: string } | null>(null);

  let request: AbortController | undefined;
  let loadFailed = $state(false);

  async function load() {
    request?.abort();
    const { signal } = (request = new AbortController());
    loadFailed = false;
    try {
      const data = await api<{ categories: Category[]; items: Item[] }>(`/api/stores/${store.id}/catalog`, { signal });
      error = "";
      categories = data.categories;
      items = data.items;
    } catch (e) {
      if (signal.aborted) return;
      loadFailed = true;
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    } finally {
      if (!signal.aborted) loading = false;
    }
  }
  $effect(() => { void store.id; void load(); return () => request?.abort(); });

  async function saveCategory(event: Event) {
    event.preventDefault();
    error = "";
    try {
      if (editingCat) {
        await api(`/api/categories/${editingCat.id}`, { method: "PUT", body: JSON.stringify({ name: catName }) });
      } else {
        await api(`/api/stores/${store.id}/categories`, json({ name: catName }));
      }
      catName = ""; editingCat = null;
      toast(t(locale, "toastCategorySaved"));
      await load();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  function openItem(item: Item | null) {
    editingItem = item;
    itemName = item?.name ?? "";
    itemDesc = item?.description ?? "";
    itemPrice = item ? (item.priceCents / 100).toFixed(2).replace(".", ",") : "";
    itemStock = String(item?.stock ?? -1);
    itemAvailable = item?.available ?? true;
    itemCategory = item?.categoryId ? String(item.categoryId) : "";
    itemPhoto = null;
    itemPhotoRemoved = false;
    itemOpen = true;
  }
  async function saveItem(event: Event) {
    event.preventDefault();
    error = "";
    const priceCents = parseMoneyToCents(itemPrice);
    if (priceCents === null) { error = t(locale, "err_generic"); return; }
    const form = new FormData();
    form.set("name", itemName);
    form.set("description", itemDesc);
    form.set("priceCents", String(priceCents));
    form.set("stock", itemStock);
    form.set("available", itemAvailable ? "1" : "0");
    form.set("categoryId", itemCategory);
    if (itemPhoto) form.set("photo", itemPhoto);
    if (itemPhotoRemoved) form.set("removePhoto", "1");
    try {
      if (editingItem) await api(`/api/items/${editingItem.id}`, { method: "PUT", body: form });
      else await api(`/api/stores/${store.id}/items`, { method: "POST", body: form });
      itemOpen = false;
      toast(t(locale, "toastItemSaved"));
      await load();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  async function doDelete() {
    if (!confirmDelete) return;
    error = "";
    try {
      await api(`/api/${confirmDelete.kind}/${confirmDelete.id}`, { method: "DELETE" });
      confirmDelete = null;
      toast(t(locale, "toastDeleted"));
      await load();
    } catch (e) {
      error = errorText(locale, e instanceof ApiError ? e.code : "generic");
    }
  }
  const categoryName = (id: number | null) =>
    categories.find((c) => c.id === id)?.name ?? t(locale, "noCategory");
</script>

<section class="panel-section">
  <header class="section-head">
    <h2>{t(locale, "catalog")}</h2>
    <button type="button" class="btn primary" onclick={() => openItem(null)}><Icon name="plus" size={16} />{t(locale, "newItem")}</button>
  </header>
  {#if error}
    <div class="form-error load-error" role="alert"><span>{error}</span>
      {#if loadFailed}<button type="button" class="btn ghost" onclick={load}>{t(locale, "retry")}</button>{/if}
    </div>
  {/if}
  {#if loading}<p class="muted">{t(locale, "loading")}</p>{/if}

  <div class="catalog-grid">
    <div class="card">
      <h3>{t(locale, "categories")}</h3>
      <form class="inline-form" onsubmit={saveCategory}>
        <label class="field grow"><span>{t(locale, "categoryName")}</span>
          <input bind:value={catName} required minlength="2" /></label>
        <button type="submit" class="btn primary">{editingCat ? t(locale, "save") : t(locale, "newCategory")}</button>
        {#if editingCat}
          <button type="button" class="btn ghost" onclick={() => { editingCat = null; catName = ""; }}>
            {t(locale, "cancel")}</button>
        {/if}
      </form>
      <ul class="simple-list">
        {#each categories as cat (cat.id)}
          <li>
            <span>{cat.name}</span>
            <span class="row-actions">
              <button type="button" class="link-btn" onclick={() => { editingCat = cat; catName = cat.name; }}>
                {t(locale, "edit")}</button>
              <button type="button" class="link-btn danger-text"
                onclick={() => (confirmDelete = { kind: "categories", id: cat.id, name: cat.name })}>
                {t(locale, "delete")}</button>
            </span>
          </li>
        {/each}
      </ul>
    </div>

    <div class="card">
      <h3>{t(locale, "items")}</h3>
      {#if items.length === 0 && !loading && !loadFailed}<p class="empty-note">{t(locale, "emptyCatalog")}</p>{/if}
      <div class="items-table-wrap">
        <table class="dense-table">
          <thead><tr>
            <th></th><th>{t(locale, "itemName")}</th><th>{t(locale, "categories")}</th>
            <th class="num">{t(locale, "itemPrice")}</th><th class="num">{t(locale, "stock")}</th>
            <th>{t(locale, "status")}</th><th></th>
          </tr></thead>
          <tbody>
            {#each items as item (item.id)}
              <tr>
                <td>
                  {#if item.hasPhoto}
                    <img class="thumb" src={`/api/items/${item.id}/photo`} alt={item.name} />
                  {:else}
                    <span class="thumb-empty" aria-hidden="true"><Icon name="image" size={18} /></span>
                  {/if}
                </td>
                <td><strong>{item.name}</strong>
                  {#if item.description}<br /><small class="muted">{item.description}</small>{/if}</td>
                <td>{categoryName(item.categoryId)}</td>
                <td class="num money">{formatMoney(item.priceCents, locale)}</td>
                <td class="num">{item.stock < 0 ? t(locale, "unlimited") : item.stock}</td>
                <td><span class="status-badge" class:st-entregue={item.available} class:st-cancelado={!item.available}>
                  {#if item.available}<Icon name="check" size={13} />{t(locale, "available")}{:else}<Icon name="x" size={13} />{t(locale, "unavailable")}{/if}</span></td>
                <td class="row-actions">
                  <button type="button" class="link-btn" onclick={() => openItem(item)}>{t(locale, "edit")}</button>
                  <button type="button" class="link-btn danger-text"
                    onclick={() => (confirmDelete = { kind: "items", id: item.id, name: item.name })}>
                    {t(locale, "delete")}</button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>
</section>

{#if itemOpen}
  <Modal title={editingItem ? `${t(locale, "edit")} · ${editingItem.name}` : t(locale, "newItem")}
    onclose={() => (itemOpen = false)}>
    <form class="stack-form" onsubmit={saveItem}>
      <PhotoField {locale} label={t(locale, "itemPhoto")}
        existingUrl={editingItem?.hasPhoto ? `/api/items/${editingItem.id}/photo` : null}
        bind:file={itemPhoto} bind:removed={itemPhotoRemoved} />
      <label class="field"><span>{t(locale, "itemName")}</span>
        <input bind:value={itemName} required minlength="2" /></label>
      <label class="field"><span>{t(locale, "itemDesc")}</span>
        <textarea bind:value={itemDesc} rows="2"></textarea></label>
      <div class="form-row">
        <label class="field grow"><span>{t(locale, "itemPrice")}</span>
          <input bind:value={itemPrice} inputmode="decimal" required /></label>
        <label class="field grow"><span>{t(locale, "itemStock")}</span>
          <input bind:value={itemStock} inputmode="numeric" /></label>
      </div>
      <Picker label={t(locale, "categories")} bind:value={itemCategory} options={[
        { value: "", label: t(locale, "noCategory") },
        ...categories.map((c) => ({ value: String(c.id), label: c.name })),
      ]} />
      <Switch bind:checked={itemAvailable} label={t(locale, "itemAvailable")} />
      {#if error}<p class="form-error" role="alert">{error}</p>{/if}
      <div class="modal-actions">
        <button type="button" class="btn ghost" onclick={() => (itemOpen = false)}>{t(locale, "cancel")}</button>
        <button type="submit" class="btn primary">{t(locale, "save")}</button>
      </div>
    </form>
  </Modal>
{/if}

{#if confirmDelete}
  <Modal danger title={`${t(locale, "delete")} · ${confirmDelete.name}`} onclose={() => (confirmDelete = null)}>
    <p>{t(locale, "deleteConfirmText")}</p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" onclick={() => (confirmDelete = null)}>{t(locale, "cancel")}</button>
      <button type="button" class="btn danger" onclick={doDelete}>{t(locale, "delete")}</button>
    </div>
  </Modal>
{/if}
