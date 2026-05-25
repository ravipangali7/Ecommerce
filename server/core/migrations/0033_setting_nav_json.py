from django.db import migrations, models


FEATURE_ORDER = [
    "flashdeal",
    "brand",
    "booking",
    "redeem",
    "blogpost",
    "emicalculator",
    "location",
    "contact",
]

FEATURE_LABELS = {
    "flashdeal": "Flash Deals",
    "brand": "Brands",
    "booking": "Book appointment",
    "redeem": "Redeem",
    "blogpost": "Blog",
    "emicalculator": "EMI Calculator",
    "location": "Locations",
    "contact": "Contact",
}


def _nav_item(item_type, key=None, ref_id=None, label="", active=True):
    if item_type in ("system", "feature"):
        item_id = f"{item_type}:{key}"
    else:
        item_id = f"{item_type}:{ref_id}"
    out = {"id": item_id, "type": item_type, "active": active, "children": []}
    if key:
        out["key"] = key
    if ref_id is not None:
        out["refId"] = ref_id
    if label:
        out["label"] = label
    return out


def seed_nav_json(apps, schema_editor):
    Setting = apps.get_model("core", "Setting")
    Category = apps.get_model("core", "Category")
    Page = apps.get_model("core", "Page")
    FeatureSetting = apps.get_model("core", "FeatureSetting")

    items = [_nav_item("system", key="all_categories", label="All Categories", active=True)]

    feature_map = {fs.model_name.strip().lower(): fs for fs in FeatureSetting.objects.all()}
    for key in FEATURE_ORDER:
        fs = feature_map.get(key)
        label = FEATURE_LABELS.get(key, key)
        active = True
        if fs:
            active = fs.is_active and fs.in_navbar
            if fs.label.strip():
                label = fs.label.strip()
        items.append(_nav_item("feature", key=key, label=label, active=active))

    for cat in Category.objects.filter(featured=True, status=True).order_by("name"):
        items.append(_nav_item("category", ref_id=cat.id, label=cat.name, active=True))

    for page in Page.objects.filter(in_header=True, status=True).order_by("position", "title"):
        items.append(_nav_item("page", ref_id=page.id, label=page.title, active=True))

    for setting in Setting.objects.all():
        setting.nav_json = items
        setting.save(update_fields=["nav_json"])


def unseed_nav_json(apps, schema_editor):
    Setting = apps.get_model("core", "Setting")
    Setting.objects.all().update(nav_json=[])


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0032_setting_storefront_theme"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="nav_json",
            field=models.JSONField(
                blank=True,
                default=list,
                help_text="Storefront header navigation tree (order, active/inactive, nested submenus).",
            ),
        ),
        migrations.RunPython(seed_nav_json, unseed_nav_json),
    ]
