'''Serices for processing Show Items'''
import logging

from app.google_drive_user import (
    get_credentials,
    clear_range,
    write_range
)

from app.tech_director.repositories.show_repositories import (
    ShowRepository
)

from app.tech_director.repositories.student_repositories import (
    StudentRepository
)

from app.functions import (
    get_high_shool_year
)

log = logging.getLogger(__name__)

class ShowService:
    '''Class for processing show requests'''

    @staticmethod
    def list_all(status):
        '''Fetches the list of students from the database.'''
        return ShowRepository.list_all(
            status
        )

    @staticmethod
    def add_show(data):
        '''Add a new show'''
        new_show_id = ShowRepository.add_show(data)
        return {'index_id':new_show_id}

    @staticmethod
    def update_show(data):
        '''Update show info'''
        return ShowRepository.update_show(data)

    @staticmethod
    def list_show_members(show_id):
        '''Fetches the list of av club members'''
        return ShowRepository.list_show_members(show_id)

    @staticmethod
    def list_channel_mic_assignments(show_id):
        '''Fetches the list of actor mics/channels for a show'''
        return ShowRepository.list_channel_mic_assignments(show_id)

    @staticmethod
    def list_show_names_options(status):
        '''Generate a list of active students for a dropdown'''
        show_list =  ShowRepository.list_all(
            status,
        )
        option_list = [('','')]
        for show in show_list:
            this_option = (show['index_id'], show['name'])
            option_list.append(this_option)
        return option_list

    @staticmethod
    def assign_student_show(data, state):
        '''Assign a student to a group (assignment_type)'''
        assignment_group = "show"
        show_id = data.pop("show_id", None)
        if state == 'new':
            student_id = StudentRepository.add_student(data)
        else:
            student_id = data['student_id']

        insert_data = {
            'student_id':student_id,
            'show_id':show_id
        }
        new_assignment_id = StudentRepository.add_assignment(insert_data, assignment_group)
        student_details = StudentRepository.get_student_details(student_id)
        student_details[0]['index_id'] = new_assignment_id
        return student_details[0]

    @staticmethod
    def assign_channel_mic_show(data):
        '''Assign Channel/Mic to Student/Show'''
        if 'field' in data and 'value' in data:
            row_result = ShowRepository.fetch_mic_channel_row(data['index_id'])
            field = data['field']
            update_data = {
                field:data['value'],
                'index_id':data['index_id'],
                'student_id':row_result['student_id'],
                'show_id': row_result['show_id']
            }
        else:
            update_data = data
        return ShowRepository.assign_channel_mic_show(update_data)

    @staticmethod
    def get_cast_sheet(show_id):
        '''Get cast list for cast sheet'''

        sheet_id_row = ShowRepository.get_cast_sheet_id(show_id)
        sheet_id = sheet_id_row[0]['cast_mic_sheet']

        rows = ShowRepository.get_cast_sheet(show_id)

        data = {}

        for row in rows:
            student_id = row['student_id']

            if student_id not in data:
                data[student_id] = {
                    'student_id': student_id,
                    'full_name': row['full_name'],
                    'graduation_year': row['graduation_year'],
                    'channel': row['channel'],
                    'mic': row['mic'],
                    'roles': []
                }

            if row['role_description']:
                data[student_id]['roles'].append(
                    row['role_description']
                )

        data = [
            {**student, 'roles': ','.join(student['roles'])}
            for student in data.values()
        ]
        results = {
            'data':data,
            'sheet_id':sheet_id
        }

        return results

    @staticmethod
    def update_google_sheet(show_id):
        '''Update Google Sheet for '''
        result = ShowService.get_cast_sheet(show_id['show_id'])
        sheet_id = result['sheet_id']

        table_data = [[
            'Channel Number',
            'Mic Number',
            'Actor Name',
            'Role(s)'
        ]]

        for row in result['data']:
            formatted_roles = row['roles'].replace(",","\n")
            grade_display = get_high_shool_year(row['graduation_year'])
            name_display = f"{row['full_name']} ({grade_display})"
            table_data.append([row['channel'], row['mic'], name_display, formatted_roles])

        range_name = "Cast and Characters"

        creds = get_credentials()
        clear_response = clear_range(creds, sheet_id, range_name)
        write_response = write_range(creds, sheet_id, range_name, table_data)

        response = {
            'clear_response':clear_response,
            'write_response':write_response
        }

        return response
