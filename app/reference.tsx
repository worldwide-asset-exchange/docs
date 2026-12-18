import { createOpenAPIPage } from 'fumadocs-openapi/ui';

export default createOpenAPIPage({
    async loadDocument(id) {
        const response = await fetch('/openapi/' + id + '.json');
        if (!response.ok) throw new Error('Cannot load ' + id + ' schema');
        return response.json();
    },
});
