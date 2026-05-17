from django.conf import settings

from django.db import migrations, models

import django.db.models.deletion





BOOKING_TYPE = migrations.CreateModel(

    name="BookingType",

    fields=[

        ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),

        ("created_at", models.DateTimeField(auto_now_add=True)),

        ("updated_at", models.DateTimeField(auto_now=True)),

        ("name", models.CharField(max_length=120, unique=True)),

    ],

    options={

        "ordering": ["name", "id"],

    },

)



BOOKING = migrations.CreateModel(

    name="Booking",

    fields=[

        ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),

        ("created_at", models.DateTimeField(auto_now_add=True)),

        ("updated_at", models.DateTimeField(auto_now=True)),

        ("name", models.CharField(max_length=120)),

        ("email", models.EmailField(max_length=254)),

        ("date", models.DateField()),

        ("time", models.TimeField()),

        (

            "status",

            models.CharField(

                choices=[

                    ("pending", "Pending"),

                    ("accepted", "Accepted"),

                    ("rejected", "Rejected"),

                    ("cancelled", "Cancelled"),

                    ("completed", "Completed"),

                ],

                default="pending",

                max_length=20,

            ),

        ),

        ("reject_reason", models.TextField(blank=True)),

        (

            "booking_type",

            models.ForeignKey(

                on_delete=django.db.models.deletion.PROTECT,

                related_name="bookings",

                to="core.bookingtype",

            ),

        ),

        (

            "user",

            models.ForeignKey(

                blank=True,

                null=True,

                on_delete=models.SET_NULL,

                related_name="bookings",

                to=settings.AUTH_USER_MODEL,

            ),

        ),

    ],

    options={

        "ordering": ["-date", "-time", "-id"],

    },

)





def create_booking_tables_if_needed(apps, schema_editor):

    existing = set(schema_editor.connection.introspection.table_names())

    if "core_bookingtype" not in existing:

        schema_editor.create_model(apps.get_model("core", "BookingType"))

    if "core_booking" not in existing:

        schema_editor.create_model(apps.get_model("core", "Booking"))





def drop_booking_tables_if_present(apps, schema_editor):

    existing = set(schema_editor.connection.introspection.table_names())

    if "core_booking" in existing:

        schema_editor.delete_model(apps.get_model("core", "Booking"))

    if "core_bookingtype" in existing:

        schema_editor.delete_model(apps.get_model("core", "BookingType"))





class Migration(migrations.Migration):



    dependencies = [

        ("core", "0030_merge_0028_featuresetting_0029_setting_color_json"),

        migrations.swappable_dependency(settings.AUTH_USER_MODEL),

    ]



    operations = [

        migrations.SeparateDatabaseAndState(

            state_operations=[BOOKING_TYPE, BOOKING],

            database_operations=[

                migrations.RunPython(create_booking_tables_if_needed, drop_booking_tables_if_present),

            ],

        ),

    ]


