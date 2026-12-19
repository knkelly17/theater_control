'''Repository (DB) handling'''
import logging
from app.functions_db import (
    insert_db,
    update_db,
    upsert_db,
    query_db,
    check_row_exists
)

# from .tech_director_repository import ASSIGNMENT_TABLES # pylint: disable=relative-beyond-top-level

log = logging.getLogger(__name__)

class ShowRepository:
    '''Functions used for interacting with show db tables'''

    @staticmethod
    def add_show(data):
        '''Add show to the shows table'''
        return insert_db("shows", data)

    @staticmethod
    def update_show(data):
        '''Update show field'''
        data_values = {
            data['field']:data['value']
        }
        return update_db(
            "shows", 
            data['index_id'],
            data_values
        )

    @staticmethod
    def list_show_members(show_id):
        '''Fetches students assigned to a show'''

        where_object = {
                "conditions": [
                    {
                        "column": "assignments_show.show_id",
                        "operator": "=",
                        "value": show_id
                    },
                ],
            }

        joins = [
            "LEFT JOIN students ON assignments_show.student_id = students.index_id",
            "LEFT JOIN teams ON assignments_show.team_id = teams.index_id"
            ]

        fields = "assignments_show.index_id as index_id, " \
        "students.index_id as student_id, " \
        "CONCAT(students.first_name,' ',students.last_name) AS full_name, " \
        "students.first_name, students.last_name, " \
        "teams.name as teamName, assignments_show.team_id, " \
        "students.graduation_year, assignments_show.notes, students.email, " \
        "assignments_show.role_description, assignments_show.status_id, " \
        "students.parent_name, students.parent_email, assignments_show.show_id"

        return query_db (
                fields,
                "assignments_show",
                where_object,
                "full_name ASC",
                joins
            )

    @staticmethod
    def list_channel_mic_assignments(show_id):
        '''Fetches students with mic and channel assignments for a show'''

        sub_query = {
            "field_list": "DISTINCT a.show_id, a.student_id",
            "where_object": {
                "connector": "AND",
                "conditions": [
                    {
                        "column": "a.show_id",
                        "operator": "=",
                        "value": show_id
                    },
                    {
                        "column": "t.name",
                        "operator": "=",
                        "value": "Cast"
                    },
                ],
            },
            "joins": [
                "JOIN teams AS t ON a.team_id = t.index_id"
            ],
            "table": "assignments_show AS a ",
            "result_alias": "c"

        }


        where_object = {}

        joins = [
            "JOIN students AS s ON c.student_id = s.index_id",
            "LEFT JOIN assignments_channel_mic AS acm ON c.student_id = acm.student_id " \
                "AND c.show_id = acm.show_id"
        ]

        fields = "acm.index_id, c.student_id, c.show_id, " \
            "CONCAT(s.first_name, ' ', s.last_name) AS full_name, " \
            "acm.channel, acm.mic, acm.notes"

        return query_db (
                fields,
                sub_query,
                where_object,
                "full_name ASC",
                joins
            )

    @staticmethod
    def fetch_mic_channel_row(index_id):
        '''Get existing channel mic assigment'''

        fields = "student_id, show_id"
        table = "assignments_channel_mic"

        where_object = {
            "connector": "AND",
            "conditions": [
                {
                    "column": "index_id",
                    "operator": "=",
                    "value": index_id
                },
            ],
        }

        joins = []
        order = ''

        query_result = query_db (
            fields,
            table,
            where_object,
            order,
            joins
        )
        return query_result[0]

    @staticmethod
    def get_cast_sheet_id(show_id):
        '''Get Google Sheet ID for a show'''
        fields = "cast_mic_sheet"
        table = "shows"
        where_object = {
            "conditions": [
                {
                    "column": "index_id",
                    "operator": "=",
                    "value": show_id
                }
            ]
        }
        joins = []
        order = ""
        return query_db (
                    fields,
                    table,
                    where_object,
                    order,
                    joins
                )

    @staticmethod
    def get_cast_sheet(show_id):
        '''Get Data to populate a cast sheet'''

        fields = "s.index_id AS student_id, " \
            "CONCAT(s.first_name, ' ', s.last_name) AS full_name, s.graduation_year, " \
            "a.role_description, acm.channel, acm.mic"

        table = "assignments_show AS a"

        where_object = {
            "conditions": [
                {
                    "column": "a.show_id",
                    "operator": "=",
                    "value": show_id
                },
                {
                    "column": "t.name",
                    "operator": "=",
                    "value": 'Cast'
                },
            ],
        }
        joins = [
            "LEFT JOIN students AS s ON s.index_id = a.student_id",
            "LEFT JOIN assignments_channel_mic AS acm ON a.student_id = acm.student_id "
                "AND a.show_id = acm.show_id",
            "JOIN teams AS t ON a.team_id = t.index_id"
        ]

        order = "acm.channel ASC"

        return query_db (
            fields,
            table,
            where_object,
            order,
            joins
        )

    @staticmethod
    def assign_channel_mic_show(data):
        '''Assign channel/mic for a student/show'''
        table_name = "assignments_channel_mic"

        update_fields = [*data]

        return upsert_db(
            table_name,
            data,
            update_fields,
        )

    @staticmethod
    def list_all(status):
        '''Fetches the list of shows from the database.'''


        fields = "shows.index_id as index_id, " \
            "shows.name, " \
            "DATE_FORMAT(opening_date, '%Y-%m-%d') as opening_date, " \
            "shows.status_id, shows.cast_mic_sheet"
        sort = "shows.opening_date ASC"

        where_object = None

        if status == "active":
            where_object = {
                "connector": "AND",
                "conditions": [
                    {
                        "column": "shows.status_id", 
                        "operator": "=", 
                        "value": 1
                    }
                ],
            }

        joins = None

        return query_db (
            fields,
            "shows", 
            where_object,
            sort,
            joins
        )

    @staticmethod
    def check_for_show_assignment(index_id):
        '''Check if a row exists for this student'''
        return check_row_exists("assignments_show", "index_id", index_id)
