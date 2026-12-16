'''Repository (DB) handling'''
import logging
from app.functions_db import (
    insert_db,
    update_db,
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
    def list_all(status):
        '''Fetches the list of shows from the database.'''


        fields = "shows.index_id as index_id, " \
            "shows.name, " \
            "DATE_FORMAT(opening_date, '%Y-%m-%d') as opening_date, " \
            "shows.status_id"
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
