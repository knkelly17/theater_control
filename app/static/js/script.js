const originalFetch = window.fetch.bind(window);

const TabulatorActions = {

    async createRow(target, endpoint, requiredFields=[], excludedFields = []) {
        let row = null;

        if (target && typeof target.getData === "function") {
            row = target;
        } else if (target && typeof target.getRow === "function") {
            row = target.getRow();
        }

        if (!row || typeof row.getData !== "function") {
            return Promise.resolve(null);
        }

        const rowValues = row.getData();
        const payloadToSend = removeExcludedFields(rowValues, excludedFields);

        const missingFields = requiredFields.filter(field =>
            payloadToSend[field] === undefined || payloadToSend[field] === ""
        );

        if (missingFields.length > 0) {
            return Promise.reject(
                new Error(`Please complete: ${missingFields.join(", ")}.`)
            );
        }

        const data = await api.post(
            endpoint,
            preparePayload(payloadToSend)
        );

        row.update(data);
        row.getElement().classList.add("w3-pale-green");
        setTimeout(() => row.getElement().classList.remove("w3-pale-green"), 2000);

    },

    async sendCellUpdate(cell, endpoint, payload) {
        const payloadToSend = normalizePayloadForDb(payload);

        await api.put(
            endpoint,
            preparePayload(payloadToSend),
        );

        cell.getElement().classList.add("w3-pale-green");
        setTimeout(
            () => cell.getElement().classList.remove("w3-pale-green"),
            1000,
        );
    },

    async updateCell(cell, { endpoint, idField }, nullableFields = []) {
        const rowValues = cell.getRow().getData();
        const value = nullableFields.includes(cell.getField()) &&
            cell.getValue() === ""
            ? null
            : cell.getValue();

        return TabulatorActions.sendCellUpdate(cell, endpoint, {
            index_id: rowValues[idField],
            field: cell.getField(),
            value,
        });
    },

    async updateSubTableCell(cell, payload, endpoint) {
        return TabulatorActions.sendCellUpdate(cell, endpoint, payload);
    },

    async getData(endpoint) {
        try {
            const data = await api.get(
                endpoint
            );
            return data;
        } catch(error) {
            console.error(error)
        }
    },

    submitStudentMemberShip(thisTarget, extraFields = {}, baseEndpoint){
        const thisModal = thisTarget.closest('.add-member-modal');
        const targetForm = thisModal.querySelector('.student_assignment_form');
        const errorField = thisModal.querySelector('.errorField');
        const extraFieldKeys = Object.keys(extraFields);
        
        const thisFieldCollection = thisModal.querySelectorAll('.submit_assignment_fields')

        const hasStudentId = Array.from(thisFieldCollection)
            .some(element => element.id === "student_id");

        const inputCollection = {
            ...Object.fromEntries(
            Array.from(thisFieldCollection).map((field) => [field.id, field.value])
            ),
            ...extraFields,
        };

        let student_id = null;
        let submit_endpoint = null;

        const requiredFields = [
            ...(hasStudentId
                ? ["student_id"]
                : ["first_name", "last_name", "email", "graduation_year"]),
            ...Object.keys(extraFields),
            ];

        const uniqueRequiredFields = [...new Set(requiredFields)];

        const excludedFields = hasStudentId ? [] : [
            'full_name',
            'class',
            'notes',
            'status_id',
            'index_id'
            ];

        let state = null

        if (hasStudentId) { //existing student
            student_id = inputCollection['student_id']
            if (isNaN(parseFloat(student_id))) {
            errorField.textContent = "Student must be chosen before submission.  (Click 'X' to cancel form.)";
            return
            } 
            state = 'existing'   
        } else { //new student
            state = 'new'
            const isNonBlank = (value) => String(value ?? "").trim().length > 0;

            const validations = [
            [
                isNonBlank(inputCollection.first_name) &&
                isNonBlank(inputCollection.last_name),
                "First and last name are required. Click 'X' to cancel form."
            ],
            [
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inputCollection.email),
                "Valid Email is required. Click 'X' to cancel form."
            ],
            [
                /^\d{4}$/.test(inputCollection.graduation_year),
                "Valid Graduation Year is required. Click 'X' to cancel form."
            ],
            ];

            const invalidValidation = validations.find(([isValid]) => !isValid);

            if (invalidValidation) {
            errorField.textContent = invalidValidation[1];
            return;
            }
        }
        submit_endpoint = `${baseEndpoint}/${state}/`

        pageTable.addRow({index_id: null, ...inputCollection }, true)
            .then(async function(row) {
            try {
                return await TabulatorActions.createRow(row, submit_endpoint, uniqueRequiredFields, excludedFields);
            } catch (error) {
                row.delete();
                throw error;
            }
            })
            .then(async function() {
            if (hasStudentId) {
                await TechDirectorActions.refreshAvailableStudentOptions(assignment_group);
            }
            thisModal.style.display='none'
            if (targetForm) {
                targetForm.reset();
            }
            errorField.textContent = '';
            })
            .catch(function(error) {
            errorField.textContent = error.message;
            });

    }

}

const PageSetup = {

    toggleSubTable(cell) {
        const currentRow = cell.getRow();
        const rowEl = currentRow.getElement();
        const holder = rowEl._subTableHolder;
        const subTable = rowEl._subTableInstance;
        const iconEl = rowEl.querySelector(".toggle-icon");

        if (!holder) {
            return;
        }

        if (holder.style.display === "none") {
            cell.getTable().getRows("active").forEach((otherRow) => {
                if (otherRow.getIndex() === currentRow.getIndex()) {
                    return;
                }

                const otherRowEl = otherRow.getElement();
                const otherHolder = otherRowEl._subTableHolder;

                if (otherHolder?.style.display === "block") {
                    otherHolder.style.display = "none";

                    otherRowEl
                        .querySelector(".toggle-icon")
                        ?.classList.replace(
                            "fa-caret-down",
                            "fa-caret-right",
                        );
                }
            });

            holder.style.display = "block";
            iconEl?.classList.replace("fa-caret-right", "fa-caret-down");
            subTable.redraw(true);
            return;
        }

        holder.style.display = "none";
        iconEl?.classList.replace("fa-caret-down", "fa-caret-right");
    },

    activeAllSelection({
        allButton,
        activeButton,
        pageTable,
        tableBaseUrl
    }) {

        let url;

        const selectorButtons = document.querySelectorAll(".active-selector");
        
        selectorButtons.forEach(button => {
            button.addEventListener('click', (event) => {
                const clickedButton = event.target;
                const clickedSpanLabel = clickedButton.dataset.spanLabel;

                const otherButton = Array.from(selectorButtons).find(btn => btn !== clickedButton);
                const otherSpanLabel = otherButton.dataset.spanLabel;
                const action = clickedButton['id']

                if (action == "see_all_records") {
                    url = tableBaseUrl+"/all"
                } else if (action == "see_active_records") {
                    url = tableBaseUrl+"/active"
                }

                clickedButton.classList.replace("w3-show", "w3-hide");
                document.getElementById(clickedSpanLabel).style.display = "inline-block";
                otherButton.classList.replace("w3-hide", "w3-show");
                document.getElementById(otherSpanLabel).style.display = "none";
                pageTable.setData(url);
            });
        });
    },
    
    setupManageRecordChanges({
        table,
        addButton,
        cancelButton,
        errorField,
        createEndpoint,
        updateTarget,
        updateTargets,
        fieldEntities,
        requiredFields,
        excludedFields,
        nullableFields = [],
        newRowData = {}
    }) {
        function setAddingState(isAdding) {
            addButton?.classList.toggle("w3-hide", isAdding);
            addButton?.classList.toggle("w3-show", !isAdding);

            cancelButton?.classList.toggle("w3-show", isAdding);
            cancelButton?.classList.toggle("w3-hide", !isAdding);
        }
        let pendingNewRow = null;
        

        table.on("cellEdited", (cell) => {
            if (excludedFields.includes(cell.getField())) {
                //console.log(cell.getField() + " is excluded by design.")
                return;
            }

            const row = cell.getRow();

            if (row.getIndex()) { // Existing-row update handling goes here.
                const target = updateTarget ??
                    updateTargets?.[fieldEntities?.[cell.getField()]];

                if (!target) {
                    console.log(`${cell.getField()} has no update target.`);
                    return;
                }

                TabulatorActions.updateCell(
                    cell,
                    target,
                    nullableFields
                )
                .then(() => {
                    errorField.textContent = "";
                    cell.getElement().classList.remove("w3-pale-red");
                    cell.getElement().classList.add("w3-pale-green");
                    setTimeout(() => cell.getElement().classList.remove("w3-pale-green"), 1000);
                })
                .catch((error) => {
                    errorField.textContent = error.message;
                    cell.getElement().classList.add("w3-pale-red");
                })
                return; 
            }

            const value = cell.getValue();
            const isEmpty = value === undefined ||
                            value === null ||
                            (typeof value === "string" && value.trim() === "");

            if (isEmpty) {
                return;
            }

            TabulatorActions.createRow(
                row,
                createEndpoint,
                requiredFields,
                excludedFields
            )
            .then(() => {
                pendingNewRow = null;
                errorField.textContent = "";
                setAddingState(false); // Row successfully created
            })
            .catch((error) => {
                errorField.textContent = error.message;
            });
        });

        addButton?.addEventListener("click", () => {
            table.addRow({...newRowData}, true).then((row) => {
                pendingNewRow = row;
                setAddingState(true); // New row is being edited
                row.select()
                setTimeout(function () {
                    row.getCells()[0]?.edit();
                }, 0);
            });
        });

        cancelButton?.addEventListener("click", () => {
            pendingNewRow?.delete();
            pendingNewRow = null;
            errorField.textContent = "";
            setAddingState(false); // New-row editing was cancelled
        });
    }
}



window.fetch = async function(...args) {
    const response = await originalFetch(...args);

    if (response && response.status === 401 && !window.location.pathname.startsWith('/profile/login')) {
        window.location.href = '/profile/login?next=' + encodeURIComponent(window.location.pathname + window.location.search);
    }

    return response;
};

function isRowComplete(rowData, requiredFields) {
    return requiredFields.every(field => {
        return rowData[field] !== undefined && rowData[field] !== "";
    });
  }

function normalizeValueForDb(value) {
    if (typeof value === "boolean") {
        return value ? 1 : 0;
    }

    if (typeof value === "string") {
        const normalized = value.trim().toLowerCase();
        if (normalized === "true") return 1;
        if (normalized === "false") return 0;
    }

    return value;
}

function normalizePayloadForDb(value) { //***this gets replaced by preparePayload 
    if (Array.isArray(value)) {
        return value.map(normalizePayloadForDb);
    }

    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value).map(([key, nestedValue]) => [key, normalizePayloadForDb(nestedValue)])
        );
    }

    return normalizeValueForDb(value);
}

function preparePayload(value) {
    if (Array.isArray(value)) {
        return value.map(preparePayload);
    }

    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value).map(([key, nestedValue]) => [key, preparePayload(nestedValue)])
        );
    }

    return normalizeValueForDb(value);
}

function sanitizeRowPayloadForDb(rowData, excludedFields = []) { //***replaced by removeExcludedFields
    if (!rowData || typeof rowData !== "object") {
        return rowData;
    }

    const sanitized = { ...rowData };
    excludedFields.forEach((field) => {
        delete sanitized[field];
    });
    return sanitized;
}

function removeExcludedFields(rowData, excludedFields = []) {
    if (!rowData || typeof rowData !== "object") {
        return rowData;
    }

    const sanitized = { ...rowData };
    excludedFields.forEach((field) => {
        delete sanitized[field];
    });
    return sanitized;
}

function editCell(cell, table, endpoint) {
    const row = cell.getRow();
    const rowValues = row.getData();
    const rowID = row.getIndex()


    const rowData = {
        "index_id": cell.getRow().getIndex(),
        "table": table,
        "field": cell.getField(),
        "value": cell.getValue()
    };
   
    sendFieldToDb(rowData, cell, endpoint);
}

function addRow(cell, table, requiredFields, endpoint) {
    const row = cell.getRow();
    const rowValues = row.getData(); 

    if (isRowComplete(rowValues, requiredFields)) {
        sendNewRowToDB(rowValues, row, table, endpoint);
    }

    return;
}

async function addRowAPI(target, endpoint, requiredFields=[], excludedFields = []) {
    let row = null;

    if (target && typeof target.getData === "function") {
        row = target;
    } else if (target && typeof target.getRow === "function") {
        row = target.getRow();
    }

    if (!row || typeof row.getData !== "function") {
        return Promise.resolve(null);
    }

    const rowValues = row.getData();
    //const payloadForDb = removeExcludedFields(rowValues, excludedFields);
    const payloadToSend = removeExcludedFields(rowValues, excludedFields);

    const missingFields = requiredFields.filter(field =>
        payloadToSend[field] === undefined || payloadToSend[field] === ""
    );

    if (missingFields.length > 0) {
        return Promise.reject(
            new Error(`Please complete: ${missingFields.join(", ")}.`)
        );
    }

    const data = await api.post(
        endpoint,
        preparePayload(payloadToSend)
    );

    row.update(data);
    row.getElement().classList.add("w3-pale-green");
    setTimeout(() => row.getElement().classList.remove("w3-pale-green"), 2000);

}

async function sendNewRowToDBAPI(rowData, row, endpoint) {
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(normalizePayloadForDb(rowData))
    });
 
    const data = await response.json().catch(() => ({}));

    const handledResponse = handleFetchResponse(response);

    if (!handledResponse) {
        return;
    }

    if (!response.ok) {
        throw new Error(data.message || `Request failed (${response.status})`);
    }

    row.update(data);
    row.getElement().classList.add("w3-pale-green");
    setTimeout(() => row.getElement().classList.remove("w3-pale-green"), 2000);
    
}


async function sendNewRowToDB(rowData, row, table, endpoint) {
    const sendItems = {
        table: table,
        rowData: rowData
    }
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(normalizePayloadForDb(sendItems))
    });

    const handledResponse = handleFetchResponse(response);
    if (!handledResponse) {
        return;
    }

    if (!handledResponse.ok) {
        return;
    }

    const data = await handledResponse.json();

    if (handledResponse.ok) {
        // ✅ assign index_id so it becomes a normal row
        row.update({ index_id: data.value });

        //row.getElement().style.backgroundColor = "#c8f7c5";
        row.getElement().classList.add("w3-pale-green");
        setTimeout(() => row.getElement().classList.remove("w3-pale-green"), 500);


    }
}

async function callAPIGeneric (endpoint, parameters) {
    try {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
            },
            body: JSON.stringify(normalizePayloadForDb(parameters))
        });

        const handledResponse = handleFetchResponse(response);
        if (!handledResponse) {
            return;
        }

        if (!handledResponse.ok) {
            return;
        }

        const data = await handledResponse.json();

        if (!handledResponse.ok) {
            throw new Error(data.message || "Error");
        }

        return data

    } catch (error) {
        console.error(error);
    }  
}

async function editCellAPI(cell, endpoint) {
    const row = cell.getRow();
    const rowValues = row.getData();
    const rowID = row.getIndex()


    const rowData = {
        "index_id": cell.getRow().getIndex(),
        "field": cell.getField(),
        "value": cell.getValue()
    };

    payloadToSend = normalizePayloadForDb(rowData)

    try {
        const data = await api.put(
            endpoint,
            preparePayload(payloadToSend)
        );

        cell.getElement().classList.add("w3-pale-green");
        setTimeout(() => cell.getElement().classList.remove("w3-pale-green"), 1000);
    } catch(error) {
        console.error(error);
        // ❌ error feedback
        cell.getElement().classList.add("w3-pale-red");
    }

    //sendFieldToDb(rowData, cell, endpoint);
}

async function sendFieldToDb(rowData, cell, endpoint) {
    try {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
            },
            body: JSON.stringify(normalizePayloadForDb(rowData))
        });

        const handledResponse = handleFetchResponse(response);
        if (!handledResponse) {
            return;
        }

        if (!handledResponse.ok) {
            return;
        }

        const data = await handledResponse.json();
        

        if (!handledResponse.ok) {
            throw new Error(data.message || "Error");
        }

        // ✅ success feedback
        //cell.getElement().style.backgroundColor = "#c8f7c5"; // light green
        cell.getElement().classList.add("w3-pale-green");
        setTimeout(() => cell.getElement().classList.remove("w3-pale-green"), 1000);
        // cell.setValue(data.value);

    } catch (error) {
        console.error(error);

        // ❌ error feedback
        //cell.getElement().style.backgroundColor = "#f7c5c5"; // light red
        cell.getElement().classList.add("w3-pale-red");
    }
    
}

function getHighSchoolClass(gradYear) {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-indexed (0 = January, 5 = June)
  let next_year = 0

  if (currentMonth >= 5) {
    next_year = 1
  }

  const the_grade = next_year + 12 - gradYear + currentYear
  
  switch (the_grade) {
    case 12:
      return "Senior";
    case 11:
      return "Junior";
    case 10:
      return "Sophomore";
    case 9:
      return "Freshman";
    default:
      return gradYear > currentYear ? "Not yet in High School" : "Graduated";
  }
}

function editableForNewRows(cell) {
    return !cell.getRow().getData().index_id;
}

async function activeUpdate(cell) {
    const sendItems = {
        channel: cell.getRow().getIndex(),
        field: cell.getField(),
        value: cell.getValue()
    }
    const response = await fetch('/dm7/update_channel', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(sendItems)
    });

    if (response.status === 401) {
        window.location.href = '/profile/login?next=' + encodeURIComponent(window.location.pathname + window.location.search);
        return;
    }

    if (!response.ok) {
        return;
    }

    const data = await response.json();

    if (response.ok) {
        console.log("ok");
    }
}

/*
document.addEventListener("DOMContentLoaded", () => {

    const allButton = document.getElementById("see_all_records");
    const activeButton = document.getElementById("see_active_records");

    //const cancelAddButton = document.getElementById("cancel_add");
    //const addRecordButton = document.getElementById("add_record");
    

    if (allButton && activeButton && pageTable && tableData) {

        let url = tableData;

        const selectorButtons = document.querySelectorAll(".active-selector");
        
        selectorButtons.forEach(button => {
            button.addEventListener('click', (event) => {
                const clickedButton = event.target;
                const clickedSpanLabel = clickedButton.dataset.spanLabel;

                const otherButton = Array.from(selectorButtons).find(btn => btn !== clickedButton);
                const otherSpanLabel = otherButton.dataset.spanLabel;
    
                const action = clickedButton['id']
                if (action == "see_all_records") {
                    url = table_base_url+"/all"
                } else if (action == "see_active_records") {
                    url = table_base_url+"/active"
                }

                clickedButton.classList.replace("w3-show", "w3-hide");
                document.getElementById(clickedSpanLabel).style.display = "inline-block";
                otherButton.classList.replace("w3-hide", "w3-show");
                document.getElementById(otherSpanLabel).style.display = "none";
                pageTable.setData(url);
            });
        });
    }
});
*/
